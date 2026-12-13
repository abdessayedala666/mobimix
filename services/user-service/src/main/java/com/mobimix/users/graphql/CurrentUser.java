package com.mobimix.users.graphql;

import org.springframework.security.oauth2.jwt.Jwt;

/** Small helper: the user id from the JWT, or an UNAUTHORIZED error. */
final class CurrentUser {

    private CurrentUser() {
    }

    static String id(Jwt jwt) {
        if (jwt == null) {
            throw ApiException.unauthorized("Login required");
        }
        return jwt.getSubject();
    }
}
