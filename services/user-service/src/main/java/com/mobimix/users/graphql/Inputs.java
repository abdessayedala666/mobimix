package com.mobimix.users.graphql;

import java.util.List;

import com.mobimix.users.user.Priority;
import com.mobimix.users.user.TransportMode;
import com.mobimix.users.user.User;

public final class Inputs {
    private Inputs() {
    }

    public record AuthPayload(String token, User user) {
    }

    public record PreferencesInput(Priority priority, List<TransportMode> allowedModes, Integer maxWalkMeters,
                                   Boolean hasOwnBike) {
    }

    public record SaveJourneyInput(String title, String originLabel, String destinationLabel,
                                   List<TransportMode> modes, int durationMin, double costEur, int co2Grams,
                                   int transfers, String journeyRef, String details) {
    }

    public record PlaceInput(String label, double lat, double lon) {
    }

    public record RecordSearchInput(PlaceInput origin, PlaceInput destination, Priority priority, int resultCount,
                                    String bestTitle, Integer bestDurationMin, String details) {
    }

    private static final int MAX_DETAILS = 50_000;

    static String checkDetails(String details) {
        if (details != null && details.length() > MAX_DETAILS) {
            throw ApiException.badRequest("Journey details are too large");
        }
        return details;
    }
}
