package com.algolab.security;

import com.algolab.model.Api.ErrorBody;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Sliding-window rate limits kept in memory. This protects a single instance only.
 * Behind several instances, move the counters to Redis or enforce limits at the gateway.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {
    private record Rule(String name, int max, long windowMs, boolean perUser) {}

    private static final Rule AUTH = new Rule("auth", 10, 60_000, false);
    private static final Rule AI = new Rule("ai", 20, 60_000, true);
    private static final Rule BACKTEST = new Rule("backtest", 10, 60_000, true);

    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();
    private final ObjectMapper mapper;

    public RateLimitFilter(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    private Rule ruleFor(HttpServletRequest request) {
        if (!"POST".equals(request.getMethod())) return null;
        String path = request.getRequestURI();
        if (List.of("/api/auth/google/start", "/api/auth/google/callback").contains(path)) return AUTH;
        if (path.equals("/api/assistant/chat") || path.equals("/api/strategies/generate")) return AI;
        if (path.equals("/api/backtests")) return BACKTEST;
        return null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Rule rule = ruleFor(request);
        if (rule == null) {
            chain.doFilter(request, response);
            return;
        }
        String who = request.getRemoteAddr();
        if (rule.perUser()) {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof AppPrincipal p) who = p.id().toString();
        }
        long now = System.currentTimeMillis();
        Deque<Long> window = hits.computeIfAbsent(rule.name() + ":" + who, k -> new ArrayDeque<>());
        long retryAfterSeconds = 0;
        synchronized (window) {
            while (!window.isEmpty() && now - window.peekFirst() > rule.windowMs()) window.pollFirst();
            if (window.size() >= rule.max()) {
                retryAfterSeconds = Math.max(1, (rule.windowMs() - (now - window.peekFirst())) / 1000);
            } else {
                window.addLast(now);
            }
        }
        if (retryAfterSeconds > 0) {
            response.setStatus(429);
            response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            mapper.writeValue(response.getOutputStream(), new ErrorBody("Too many requests. Wait a moment and try again.", List.of()));
            return;
        }
        chain.doFilter(request, response);
    }
}
