package com.algolab.marketdata;

import com.algolab.config.AppProperties;
import com.algolab.engine.Bar;
import com.algolab.model.Api.Candle;
import com.algolab.model.Api.InstrumentInfo;
import com.algolab.model.Api.MarketDataStatus;
import com.algolab.web.ApiException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/market-data")
public class MarketDataController {
    private static final int MAX_LIMIT = 5000;
    private final MarketDataProvider provider;
    private final AppProperties props;

    public MarketDataController(MarketDataProvider provider, AppProperties props) {
        this.provider = provider;
        this.props = props;
    }

    @GetMapping("/status")
    MarketDataStatus status() {
        return provider.status();
    }

    @GetMapping("/instruments")
    List<InstrumentInfo> instruments(@RequestParam(name = "q", required = false) String q) {
        return provider.search(q);
    }

    @GetMapping("/instrument")
    InstrumentInfo instrument(@RequestParam String symbol,
                              @RequestParam(defaultValue = "1d") String interval) {
        if (!props.supportedTimeframes().contains(interval)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Unsupported interval. Supported: " + String.join(", ", props.supportedTimeframes()) + ".");
        }
        return provider.find(symbol, interval).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "No " + interval + " data for " + symbol + "."));
    }

    @GetMapping("/candles")
    List<Candle> candles(@RequestParam String symbol, @RequestParam String interval,
                         @RequestParam(defaultValue = "20") int limit,
                         @RequestParam(required = false) String startDate,
                         @RequestParam(required = false) String endDate) {
        if (!props.supportedTimeframes().contains(interval)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Unsupported interval. Supported: " + String.join(", ", props.supportedTimeframes()) + ".");
        }
        InstrumentInfo info = provider.find(symbol).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "No data for " + symbol + "."));
        if (!info.intervals().contains(interval)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, info.symbol() + " has no " + interval + " data. Available: " + String.join(", ", info.intervals()) + ".");
        }
        LocalDate from = parseDateOrNull(startDate, "startDate");
        LocalDate to = parseDateOrNull(endDate, "endDate");
        if (from != null && to != null && from.isAfter(to)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Start date must be on or before end date.");
        }
        int n = Math.max(1, Math.min(limit, MAX_LIMIT));
        List<Bar> bars = provider.bars(info.symbol(), interval, from, to);
        return bars.subList(Math.max(0, bars.size() - n), bars.size()).stream()
                .map(b -> new Candle(b.ts().toString(), b.open(), b.high(), b.low(), b.close(), b.volume())).toList();
    }

    private static LocalDate parseDateOrNull(String raw, String field) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return LocalDate.parse(raw.trim());
        } catch (DateTimeParseException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid " + field + ". Use YYYY-MM-DD.");
        }
    }
}
