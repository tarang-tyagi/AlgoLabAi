package com.algolab.web;

import com.algolab.model.Api.ValidationIssue;
import java.util.List;
import org.springframework.http.HttpStatus;

/** An error whose message is safe to show to users. */
public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final List<ValidationIssue> issues;

    public ApiException(HttpStatus status, String message) {
        this(status, message, List.of());
    }

    public ApiException(HttpStatus status, String message, List<ValidationIssue> issues) {
        super(message);
        this.status = status;
        this.issues = issues;
    }

    public HttpStatus status() {
        return status;
    }

    public List<ValidationIssue> issues() {
        return issues;
    }
}
