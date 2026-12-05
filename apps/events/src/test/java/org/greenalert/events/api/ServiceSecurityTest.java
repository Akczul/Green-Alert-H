package org.greenalert.events.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.concurrent.atomic.AtomicInteger;
import org.greenalert.events.config.Settings;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ServiceSecurityTest {
    @Test void credencialesDeUsuarioNoAbrenRutasInternasNiTokenDeServicioPermiteReconciliar() throws Exception {
        var settings = mock(Settings.class);
        when(settings.serviceToken()).thenReturn("s".repeat(40));
        when(settings.reconcileToken()).thenReturn("r".repeat(40));
        var security = new ServiceSecurity(settings,new ObjectMapper());
        String[][] routes = {{"POST","/api/v1/events"},{"POST","/api/v1/events/batches"},
            {"GET","/api/v1/reports/00000000-0000-4000-8000-000000000001/events"},
            {"GET","/api/v1/indicators"},{"POST","/api/v1/reconciliation/2026-12-01"},
            {"GET","/actuator/health/readiness"},{"GET","/actuator/metrics"}};
        for(var row:routes) for(String token:new String[]{"","user-jwt", "s".repeat(40),"r".repeat(40)}) {
            var request = new MockHttpServletRequest(row[0],row[1]); request.setServletPath(row[1]);
            if(!token.isEmpty())request.addHeader("Authorization","Bearer "+token);
            var response = new MockHttpServletResponse(); var calls = new AtomicInteger();
            security.doFilter(request,response,(req,res)->calls.incrementAndGet());
            boolean allowed = token.equals(row[1].startsWith("/api/v1/reconciliation") ? "r".repeat(40) : "s".repeat(40));
            assertEquals(allowed?1:0,calls.get(),row[1]);
            if(!allowed)assertEquals(401,response.getStatus());
        }
    }
}
