package org.greenalert.events.adapter;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.net.ServerSocket;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicReference;
import org.greenalert.events.config.Settings;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class DruidAnalyticsTest {
    @Test void reconciliacionEsperaHastaQueElSnapshotNuevoSeaConsultable() throws Exception {
        var json=new ObjectMapper(); var polls=new java.util.concurrent.atomic.AtomicInteger();
        var spec=new AtomicReference<JsonNode>();
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/", exchange -> {
            String path=exchange.getRequestURI().getPath(); String response;
            if(path.endsWith("/status")) response="{\"status\":{\"status\":\"SUCCESS\"}}";
            else if(path.equals("/druid/indexer/v1/task")) {
                spec.set(json.readTree(exchange.getRequestBody())); response="{\"task\":\"test-task\"}";
            } else {
                var query=json.readTree(exchange.getRequestBody());
                assertFalse(query.path("context").path("useCache").asBoolean());
                response="[{\"n\":"+(polls.incrementAndGet()==1?1:2)+"}]";
            }
            byte[] bytes=response.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200,bytes.length); exchange.getResponseBody().write(bytes); exchange.close();
        }); server.start();
        try {
            var events=java.util.stream.IntStream.range(0,2).mapToObj(i->new org.greenalert.events.domain.EnvironmentalEvent(
                java.util.UUID.randomUUID(),java.util.UUID.randomUUID(),1,
                org.greenalert.events.domain.EnvironmentalEvent.EventType.REPORT_CREATED,
                Instant.parse("2000-01-09T12:00:00Z"),i,"sintetico",1,null)).toList();
            var result=client("http://127.0.0.1:"+server.getAddress().getPort()).replace(java.time.LocalDate.parse("2000-01-09"),events);
            assertEquals("SUCCESS",result.state()); assertEquals(2,polls.get());
            assertTrue(spec.get().path("spec").path("ioConfig").path("dropExisting").asBoolean());
            assertFalse(spec.get().path("context").has("awaitSegmentAvailabilityTimeoutMillis"));
        } finally { server.stop(0); }
    }
    private DruidAnalytics client(String url) {
        return new DruidAnalytics(new Settings("s".repeat(32),"r".repeat(32),"localhost",9042,
            "datacenter1","greenalert_events","","",url,url,1,8,30),new ObjectMapper());
    }
    @Test void consultaDruidSinUpgradeH2cYConParametros() throws Exception {
        var upgrade = new AtomicReference<String>();
        var body = new AtomicReference<String>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/druid/v2/sql", exchange -> {
            upgrade.set(exchange.getRequestHeaders().getFirst("Upgrade"));
            body.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] response = "[{\"reportsCreated\":1}]".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();
        try {
            String url = "http://127.0.0.1:" + server.getAddress().getPort();
            var settings = new Settings("s".repeat(32),"r".repeat(32),"localhost",9042,
                "datacenter1","greenalert_events","","",url,url,1,8,30);
            var json = new ObjectMapper();
            var data = new DruidAnalytics(settings,json).indicators(
                Instant.parse("2026-12-01T00:00:00Z"),Instant.parse("2026-12-02T00:00:00Z"),null,null,null);
            assertNull(upgrade.get(), "No negociar HTTP/2 cleartext con Druid");
            assertEquals(1,data.get(0).get("reportsCreated").asInt());
            var request = json.readTree(body.get());
            assertEquals(1796083200000L,request.get("parameters").get(0).get("value").asLong());
            assertTrue(request.get("query").asText().contains("MILLIS_TO_TIMESTAMP(?)"));
        } finally { server.stop(0); }
    }
    @Test void aceptaRespuestaChunkedConTrailerDeDruid() throws Exception {
        try(var listener=new ServerSocket(0,1,java.net.InetAddress.getLoopbackAddress())) {
            var served=CompletableFuture.runAsync(()->{
                try(var socket=listener.accept()) {
                    socket.setSoTimeout(5000);
                    var input=new BufferedReader(new InputStreamReader(socket.getInputStream(),StandardCharsets.UTF_8));
                    String line; int length=0;
                    while(!(line=input.readLine()).isEmpty()) {
                        if(line.toLowerCase().startsWith("content-length:")) length=Integer.parseInt(line.substring(15).trim());
                    }
                    for(int i=0;i<length;i++) input.read();
                    String body="[{\"reportsCreated\":1}]";
                    String response="HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\nTrailer: X-Druid-Response-Complete\r\nConnection: close\r\n\r\n"+
                        Integer.toHexString(body.length())+"\r\n"+body+"\r\n0\r\nX-Druid-Response-Complete: true\r\n\r\n";
                    socket.getOutputStream().write(response.getBytes(StandardCharsets.UTF_8));
                } catch(Exception e) { throw new RuntimeException(e); }
            });
            var data=client("http://127.0.0.1:"+listener.getLocalPort()).indicators(
                Instant.parse("2026-12-01T00:00:00Z"),Instant.parse("2026-12-02T00:00:00Z"),null,null,null);
            assertEquals(1,data.get(0).get("reportsCreated").asInt());
            served.get(5,java.util.concurrent.TimeUnit.SECONDS);
        }
    }
}
