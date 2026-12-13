package com.mobimix.users.graphql;

import com.mobimix.users.graphql.Inputs.PreferencesInput;
import com.mobimix.users.user.Preferences;
import com.mobimix.users.user.User;
import com.mobimix.users.user.UserRepository;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Controller;

/** The current user and their preferences. */
@Controller
public class UserController {

    private final UserRepository users;

    public UserController(UserRepository users) {
        this.users = users;
    }

    /** Returns null (not an error) without a token, so the frontend can simply ask "who am I?". */
    @QueryMapping
    public User me(@AuthenticationPrincipal Jwt jwt) {
        return jwt == null ? null : users.findById(jwt.getSubject()).orElse(null);
    }

    @MutationMapping
    public Preferences updatePreferences(@Argument PreferencesInput input, @AuthenticationPrincipal Jwt jwt) {
        User user = users.findById(CurrentUser.id(jwt))
                .orElseThrow(() -> ApiException.unauthorized("Account not found"));
        Preferences current = user.preferences();

        if (input.maxWalkMeters() != null
                && (input.maxWalkMeters() < Preferences.MIN_WALK || input.maxWalkMeters() > Preferences.MAX_WALK)) {
            throw ApiException.badRequest("maxWalkMeters must be between " + Preferences.MIN_WALK
                    + " and " + Preferences.MAX_WALK);
        }
        if (input.allowedModes() != null && input.allowedModes().isEmpty()) {
            throw ApiException.badRequest("Allow at least one transport mode");
        }

        Preferences updated = new Preferences(
                input.priority() != null ? input.priority() : current.priority(),
                input.allowedModes() != null ? input.allowedModes() : current.allowedModes(),
                input.maxWalkMeters() != null ? input.maxWalkMeters() : current.maxWalkMeters(),
                input.hasOwnBike() != null ? input.hasOwnBike() : current.hasOwnBike());
        users.save(user.withPreferences(updated));
        return updated;
    }
}
