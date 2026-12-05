package org.greenalert.events.application;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.greenalert.events.domain.*;
import org.junit.jupiter.api.Test;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BatchCapacityTest {
    private EnvironmentalEvent event() {
        return new EnvironmentalEvent(UUID.randomUUID(), UUID.randomUUID(), 1,
            EnvironmentalEvent.EventType.REPORT_CREATED, Instant.now().minusSeconds(1).truncatedTo(java.time.temporal.ChronoUnit.MILLIS), 1, "aire", 2, null);
    }
    @Test void saturacionCancelaPendientesPurgaColaYRecupera() throws Exception {
        var executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1); executor.setMaxPoolSize(1); executor.setQueueCapacity(1); executor.initialize();
        var entered = new CountDownLatch(1); var released = new CountDownLatch(1);
        var calls = new AtomicInteger(); var store = mock(EventStore.class);
        when(store.save(any())).thenAnswer(invocation -> {
            if(calls.incrementAndGet()==1) { entered.countDown(); released.await(3,TimeUnit.SECONDS); }
            return true;
        });
        var service = new EventService(store, mock(ProjectionWriter.class), executor, new SimpleMeterRegistry());
        try {
            // Ocupar el único trabajador; el lote siguiente llena la cola y se rechaza.
            var held = executor.submit(() -> service.register(event()));
            assertTrue(entered.await(2,TimeUnit.SECONDS));
            assertThrows(RejectedExecutionException.class, () -> service.batch(List.of(event(),event()),true));
            assertEquals(0, executor.getThreadPoolExecutor().getQueue().size());
            released.countDown(); held.get(3,TimeUnit.SECONDS);
            assertEquals(1, service.batch(List.of(event()),true).size());
        } finally { released.countDown(); executor.shutdown(); }
    }
    @Test void falloDePersistenciaLiberaLockYContadoresParaReconciliar() {
        var store = mock(EventStore.class);
        when(store.save(any())).thenThrow(new IllegalStateException("fallo sintético"));
        when(store.day(any(),eq(10000))).thenReturn(List.of());
        var registry = new SimpleMeterRegistry();
        var service = new EventService(store, (day, events) -> new ProjectionWriter.Projection("demo","SUCCESS",0,day.toString()), new ThreadPoolTaskExecutor(),registry);
        assertThrows(IllegalStateException.class, () -> service.register(event()));
        assertEquals(0,registry.get("events.processing.active").gauge().value());
        assertEquals("SUCCESS",service.reconcile(java.time.LocalDate.now().minusDays(1)).state());
    }
    @Test void deadlineDeLoteInterrumpeTrabajoPendienteYRecuperaExecutor() throws Exception {
        var executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1); executor.setMaxPoolSize(1); executor.setQueueCapacity(2); executor.initialize();
        var interrupted = new CountDownLatch(1); var first = new java.util.concurrent.atomic.AtomicBoolean(true);
        var store = mock(EventStore.class);
        when(store.save(any())).thenAnswer(call -> {
            if(first.getAndSet(false)) {
                try { new CountDownLatch(1).await(35,TimeUnit.SECONDS); }
                catch(InterruptedException e) { interrupted.countDown(); Thread.currentThread().interrupt(); throw new IllegalStateException(e); }
            }
            return true;
        });
        var service = new EventService(store,mock(ProjectionWriter.class),executor,new SimpleMeterRegistry());
        try {
            var failure=assertThrows(IllegalStateException.class,()->service.batch(List.of(event(),event()),true));
            assertTrue(failure.getCause() instanceof TimeoutException);
            assertTrue(interrupted.await(2,TimeUnit.SECONDS));
            assertEquals(1,service.batch(List.of(event()),true).size());
        } finally { executor.shutdown(); }
    }
}
