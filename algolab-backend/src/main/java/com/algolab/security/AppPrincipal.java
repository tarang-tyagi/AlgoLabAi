package com.algolab.security;

import java.io.Serializable;
import java.util.UUID;

/** Stored in the HTTP session, so it must stay Serializable. */
public record AppPrincipal(UUID id, String email) implements Serializable {
    private static final long serialVersionUID = 1L;
}
