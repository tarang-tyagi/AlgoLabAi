package com.algolab.strategy;

import com.algolab.model.Api.*;
import com.algolab.security.AppPrincipal;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/strategies")
public class StrategyController {
    private final StrategyService service;

    public StrategyController(StrategyService service) {
        this.service = service;
    }

    @GetMapping
    List<StoredStrategy> list(@AuthenticationPrincipal AppPrincipal p) {
        return service.list(p.id());
    }

    @PostMapping
    StoredStrategy create(@AuthenticationPrincipal AppPrincipal p, @RequestBody StrategyWrite body) {
        return service.create(p.id(), body);
    }

    @GetMapping("/{id}")
    StoredStrategy get(@AuthenticationPrincipal AppPrincipal p, @PathVariable String id) {
        return service.get(p.id(), id);
    }

    @PutMapping("/{id}")
    StoredStrategy update(@AuthenticationPrincipal AppPrincipal p, @PathVariable String id, @RequestBody StrategyWrite body) {
        return service.update(p.id(), id, body);
    }

    @DeleteMapping("/{id}")
    ResponseEntity<Void> delete(@AuthenticationPrincipal AppPrincipal p, @PathVariable String id) {
        service.delete(p.id(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/validate")
    ValidationResult validate(@RequestBody ValidateRequest body) {
        return service.validate(body == null ? null : body.config());
    }
}
