package com.algolab.backtest;

import com.algolab.model.Api.*;
import com.algolab.security.AppPrincipal;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/backtests")
public class BacktestController {
    private final BacktestService service;

    public BacktestController(BacktestService service) {
        this.service = service;
    }

    @PostMapping
    BacktestRun create(@AuthenticationPrincipal AppPrincipal p, @RequestBody BacktestRequest body) {
        return service.create(p.id(), body);
    }

    @GetMapping
    List<BacktestRun> list(@AuthenticationPrincipal AppPrincipal p) {
        return service.list(p.id());
    }

    @GetMapping("/{id}")
    BacktestRun get(@AuthenticationPrincipal AppPrincipal p, @PathVariable String id) {
        return service.get(p.id(), id);
    }

    @GetMapping("/{id}/trades")
    List<Trade> trades(@AuthenticationPrincipal AppPrincipal p, @PathVariable String id) {
        return service.trades(p.id(), id);
    }

    @GetMapping("/{id}/equity-curve")
    List<EquityPoint> curve(@AuthenticationPrincipal AppPrincipal p, @PathVariable String id) {
        return service.curve(p.id(), id);
    }
}
