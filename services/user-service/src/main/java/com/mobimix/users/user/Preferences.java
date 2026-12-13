package com.mobimix.users.user;

import java.util.List;

/** Journey preferences, embedded in the user document. Sent by the frontend with each search. */
public record Preferences(Priority priority, List<TransportMode> allowedModes, int maxWalkMeters, boolean hasOwnBike) {

    public static final int MIN_WALK = 200;
    public static final int MAX_WALK = 3000;

    public static Preferences defaults() {
        return new Preferences(Priority.BALANCED, List.of(TransportMode.values()), 1000, true);
    }
}
