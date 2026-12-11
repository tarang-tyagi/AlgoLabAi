package com.algolab.marketdata;

import com.algolab.engine.Bar;
import com.algolab.model.Api.InstrumentInfo;
import com.algolab.model.Api.MarketDataStatus;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/**
 * Source of historical bars. Implementations must return bars in ascending timestamp order and must never
 * invent data. Add a remote provider (with caching and a licence that allows this use) by implementing this interface.
 */
public interface MarketDataProvider {
    record DateRange(LocalDate start, LocalDate end) {}

    String name();

    List<InstrumentInfo> search(String query);

    Optional<InstrumentInfo> find(String symbol);

    default Optional<InstrumentInfo> find(String symbol, String interval) {
        return find(symbol);
    }

    /** Coverage for one interval of one instrument, or empty when that interval has no data. */
    Optional<DateRange> coverage(String symbol, String interval);

    /** Bars whose UTC date is within [from, to]. Null bounds mean unbounded. */
    List<Bar> bars(String symbol, String interval, LocalDate from, LocalDate to);

    MarketDataStatus status();
}
