package org.greenalert.events.application;

import java.time.LocalDate;
import java.util.List;
import org.greenalert.events.domain.EnvironmentalEvent;

// Puerto de salida de reconciliación: el caso de uso no depende del cliente HTTP Druid.
public interface ProjectionWriter {
    record Projection(String taskId, String state, int sourceEvents, String interval) { }
    Projection replace(LocalDate day, List<EnvironmentalEvent> events);
}
