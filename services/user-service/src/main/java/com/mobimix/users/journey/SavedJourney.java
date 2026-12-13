package com.mobimix.users.journey;

import java.time.Instant;
import java.util.List;

import com.mobimix.users.user.TransportMode;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

/**
 * A journey bookmarked by a user (collection "saved_journeys").
 * It keeps a copy of the summary, because the Journey Service does not store results;
 * journeyRef is the id the Journey Service gave the journey when it was found.
 */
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
        Instant createdAt) {
}
