package org.greenalert.events.application;

import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.greenalert.events.domain.EventStore;
import org.junit.jupiter.api.Test;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReconciliationTest {
    private EventService service(ProjectionWriter writer) {
        var store = mock(EventStore.class);
        when(store.day(any(), eq(10000))).thenReturn(List.of());
        return new EventService(store, writer, new ThreadPoolTaskExecutor(), new SimpleMeterRegistry());
    }
    @Test void falloDeProyeccionLiberaCupoYPermiteReintento() {
        var fail = new AtomicBoolean(true);
        var service = service((day, events) -> {
            if (fail.getAndSet(false)) throw new IllegalStateException("Proveedor no disponible");
            return new ProjectionWriter.Projection("tarea", "SUCCESS", events.size(), day.toString());
        });
        var day = LocalDate.now(ZoneOffset.UTC).minusDays(1);
        assertThrows(IllegalStateException.class, () -> service.reconcile(day));
        assertEquals("SUCCESS", service.reconcile(day).state());
    }
    @Test void noSuperponeReconciliacionesMientrasElProveedorEstaOcupado() throws Exception {
        var entered = new CountDownLatch(1); var release = new CountDownLatch(1);
        var service = service((day, events) -> {
            entered.countDown();
            try { if (!release.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Tiempo de prueba excedido"); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IllegalStateException(e); }
            return new ProjectionWriter.Projection("tarea", "SUCCESS", 0, day.toString());
        });
        var day = LocalDate.now(ZoneOffset.UTC).minusDays(1);
        var first = CompletableFuture.supplyAsync(() -> service.reconcile(day));
        try {
            assertTrue(entered.await(3, TimeUnit.SECONDS));
            assertThrows(RejectedExecutionException.class, () -> service.reconcile(day));
        } finally { release.countDown(); }
        assertEquals("SUCCESS", first.get(5, TimeUnit.SECONDS).state());
    }
}
