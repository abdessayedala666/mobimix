package com.mobimix.users.graphql;

import java.time.Instant;
import java.util.List;

import com.mobimix.users.graphql.Inputs.SaveJourneyInput;
import com.mobimix.users.journey.SavedJourney;
import com.mobimix.users.journey.SavedJourneyRepository;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Controller;

/** The user's notebook of saved journeys. */
@Controller
public class SavedJourneyController {

    private static final int MAX_SAVED = 100;

    private final SavedJourneyRepository journeys;

    public SavedJourneyController(SavedJourneyRepository journeys) {
        this.journeys = journeys;
    }

    @QueryMapping
    public List<SavedJourney> savedJourneys(@AuthenticationPrincipal Jwt jwt) {
        return journeys.findByUserIdOrderByCreatedAtDesc(CurrentUser.id(jwt));
    }

    @MutationMapping
    public SavedJourney saveJourney(@Argument SaveJourneyInput input, @AuthenticationPrincipal Jwt jwt) {
        String userId = CurrentUser.id(jwt);
        if (input.modes() == null || input.modes().isEmpty()) {
            throw ApiException.badRequest("A journey needs at least one mode");
        }
        if (journeys.findByUserIdOrderByCreatedAtDesc(userId).size() >= MAX_SAVED) {
            throw ApiException.badRequest("You can save at most " + MAX_SAVED + " journeys");
        }
        return journeys.save(new SavedJourney(null, userId, input.title(), input.originLabel(),
                input.destinationLabel(), input.modes(), input.durationMin(), input.costEur(), input.co2Grams(),
                input.transfers(), input.journeyRef(), Inputs.checkDetails(input.details()), Instant.now()));
    }

    @MutationMapping
    public boolean deleteSavedJourney(@Argument String id, @AuthenticationPrincipal Jwt jwt) {
        String userId = CurrentUser.id(jwt);
        SavedJourney journey = journeys.findById(id)
                .filter(j -> j.userId().equals(userId)) // users can only delete their own journeys
                .orElseThrow(() -> ApiException.notFound("Saved journey not found"));
        journeys.delete(journey);
        return true;
    }
}
