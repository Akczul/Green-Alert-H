package org.greenalert.events.adapter;

import com.fasterxml.jackson.databind.*;
import java.net.URI;
import java.net.HttpURLConnection;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;
import org.greenalert.events.config.Settings;
import org.greenalert.events.domain.EnvironmentalEvent;
import org.springframework.stereotype.Component;
import org.greenalert.events.application.ProjectionWriter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Component
public class DruidAnalytics implements ProjectionWriter {
    private static final Logger log = LoggerFactory.getLogger(DruidAnalytics.class);
    private static final String DATASOURCE = "greenalert_events_v1";
    private final Settings settings;
    private final ObjectMapper json;
    public DruidAnalytics(Settings settings, ObjectMapper json) { this.settings=settings; this.json=json; }

    public Projection replace(LocalDate day, List<EnvironmentalEvent> events) {
        if (events.isEmpty()) return new Projection(null,"EMPTY",0,day+"/"+day.plusDays(1));
        String interval=day+"/"+day.plusDays(1);
        var lines = events.stream().map(e -> {
            var row=new LinkedHashMap<String,Object>();
            row.put("timestamp", e.occurredAt().toString());
            row.put("type", e.type().name()); row.put("category", e.category());
            row.put("severity", e.severity()==null?null:e.severity().toString()); row.put("zone", e.zone());
            row.put("created", e.type()==EnvironmentalEvent.EventType.REPORT_CREATED?1:0);
            return encode(row);
        }).collect(Collectors.joining("\n"));
        var dataSchema=Map.of("dataSource",DATASOURCE,
            "timestampSpec",Map.of("column","timestamp","format","iso"),
            "dimensionsSpec",Map.of("dimensions",List.of("type","category","severity","zone")),
            "metricsSpec",List.of(Map.of("type","count","name","events"),Map.of("type","longSum","name","reportsCreated","fieldName","created")),
            "granularitySpec",Map.of("type","uniform","segmentGranularity","DAY","queryGranularity","HOUR","rollup",true,"intervals",List.of(interval)));
        var io=Map.of("type","index","inputSource",Map.of("type","inline","data",lines),
            "inputFormat",Map.of("type","json"),"appendToExisting",false,"dropExisting",true);
        var spec=Map.of("type","index","spec",Map.of("dataSchema",dataSchema,"ioConfig",io,
            "tuningConfig",Map.of("type","index","maxRowsInMemory",10000)),
            "context",Map.of("forceTimeChunkLock",true));
        String task = request(settings.druidTaskUrl(), "/druid/indexer/v1/task", spec).path("task").asText();
        if (task.isBlank()) throw new IllegalStateException("Druid no devolvió taskId");
        long deadline=System.nanoTime()+Duration.ofSeconds(settings.druidTaskTimeoutSeconds()).toNanos();
        while (System.nanoTime()<deadline) {
            String state;
            try { state=request(settings.druidTaskUrl(),"/druid/indexer/v1/task/"+task+"/status",null).path("status").path("status").asText(); }
            catch(IllegalStateException e) { throw new DruidTaskException(task,"UNKNOWN"); }
            if (state.equals("SUCCESS")) {
                awaitVisible(day,events.size(),task,deadline);
                return new Projection(task,state,events.size(),interval);
            }
            if (state.equals("FAILED")) throw new DruidTaskException(task,"FAILED");
            try { Thread.sleep(500); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new DruidTaskException(task,"UNKNOWN"); }
        }
        // No se presupone cancelación remota: el operador consulta taskId antes del replay.
        throw new DruidTaskException(task,"UNKNOWN");
    }

    private void awaitVisible(LocalDate day,int expected,String task,long deadline) {
        // La tarea index simple no garantiza visibilidad inmediata. El origen es append-only e inmutable:
        // comparar SUM(events) del día completo detecta que el snapshot nuevo ya sustituyó al anterior.
        var query=Map.of("query","SELECT SUM(\"events\") AS \"n\" FROM \""+DATASOURCE+"\" WHERE \"__time\" >= MILLIS_TO_TIMESTAMP(?) AND \"__time\" < MILLIS_TO_TIMESTAMP(?)",
            "parameters",List.of(Map.of("type","BIGINT","value",day.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()),
                Map.of("type","BIGINT","value",day.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())),
            "context",Map.of("timeout",3000,"useCache",false,"populateCache",false));
        while(System.nanoTime()<deadline) {
            try {
                JsonNode rows=request(settings.druidQueryUrl(),"/druid/v2/sql",query);
                if(rows.isArray() && rows.size()==1 && rows.get(0).path("n").asLong(-1)==expected) return;
            } catch(IllegalStateException e) { /* Consulta de solo lectura: reintento acotado sin reingerir. */ }
            try { Thread.sleep(500); }
            catch(InterruptedException e) { Thread.currentThread().interrupt(); throw new DruidTaskException(task,"PUBLISHED_NOT_VISIBLE"); }
        }
        throw new DruidTaskException(task,"PUBLISHED_NOT_VISIBLE");
    }

    public JsonNode indicators(Instant from, Instant to, String category, Integer severity, String zone) {
        StringBuilder sql=new StringBuilder("SELECT TIME_FLOOR(\"__time\", 'PT1H') AS \"hour\", \"category\", \"severity\", \"zone\", SUM(\"events\") AS \"events\", SUM(\"reportsCreated\") AS \"reportsCreated\" FROM \""+DATASOURCE+"\" WHERE \"__time\" >= MILLIS_TO_TIMESTAMP(?) AND \"__time\" < MILLIS_TO_TIMESTAMP(?)");
        var params=new ArrayList<Map<String,Object>>();
        params.add(Map.of("type","BIGINT","value",from.toEpochMilli()));
        params.add(Map.of("type","BIGINT","value",to.toEpochMilli()));
        if (category!=null) { sql.append(" AND \"category\" = ?"); params.add(Map.of("type","VARCHAR","value",category)); }
        if (severity!=null) { sql.append(" AND \"severity\" = ?"); params.add(Map.of("type","VARCHAR","value",severity.toString())); }
        if (zone!=null) { sql.append(" AND \"zone\" = ?"); params.add(Map.of("type","VARCHAR","value",zone)); }
        sql.append(" GROUP BY 1,2,3,4 ORDER BY 1,2,3,4 LIMIT 10001");
        JsonNode rows=request(settings.druidQueryUrl(),"/druid/v2/sql",Map.of("query",sql.toString(),"parameters",params,"context",Map.of("timeout",5000)));
        if(rows.size()>10000) throw new IllegalArgumentException("Demasiados agregados; acotar rango o filtros");
        return rows;
    }
    public void probe() {
        request(settings.druidTaskUrl(),"/status/health",null);
        request(settings.druidQueryUrl(),"/druid/v2/sql",Map.of("query","SELECT 1"));
    }
    private String encode(Object value) {
        try { return json.writeValueAsString(value); }
        catch (Exception e) { throw new IllegalStateException("JSON inválido",e); }
    }
    private JsonNode request(String base,String path,Object body) {
        HttpURLConnection connection=null;
        try {
            // JDK HttpClient 17.0.21 rechaza los trailers de Druid 38 (CR expected).
            // HttpURLConnection conserva HTTP/1.1, timeouts y redirecciones prohibidas sin migrar datos.
            connection=(HttpURLConnection)URI.create(base+path).toURL().openConnection();
            connection.setConnectTimeout(2000); connection.setReadTimeout(8000);
            connection.setInstanceFollowRedirects(false);
            if(body!=null) {
                connection.setRequestMethod("POST"); connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type","application/json");
                byte[] payload=encode(body).getBytes(java.nio.charset.StandardCharsets.UTF_8);
                connection.setFixedLengthStreamingMode(payload.length);
                try(var output=connection.getOutputStream()) { output.write(payload); }
            }
            int status=connection.getResponseCode();
            if(status/100!=2) {
                // Diagnóstico sin SQL, cuerpo de respuesta ni credenciales de la dependencia.
                log.warn("Druid rechazó solicitud HTTP status={}", status);
                throw new IllegalStateException("Druid HTTP "+status);
            }
            try(var input=connection.getInputStream()) { return json.readTree(input); }
        } catch (java.io.IOException e) {
            log.warn("Druid fallo transporte/JSON tipo={} causa={}", e.getClass().getSimpleName(),
                e.getCause()==null?"ninguna":e.getCause().getClass().getSimpleName());
            throw new IllegalStateException("Druid no disponible",e);
        } finally { if(connection!=null) connection.disconnect(); }
    }
}
