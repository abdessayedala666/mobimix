package com.mobimix.users.journey;

import java.time.Instant;
import java.util.List;

import com.mobimix.users.user.TransportMode;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("saved_journeys")
public record SavedJourney(
        @Id String id,
        @Indexed String userId,
        String title,
        String originLabel,
        String destinationLabel,
        List<TransportMode> modes,
        int durationMin,
        double costEur,
        int co2Grams,
        int transfers,
        String journeyRef,
        String details,
        Instant createdAt) {
}
