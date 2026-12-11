package com.algolab.marketdata;

import com.algolab.config.AppProperties;
import com.algolab.engine.Bar;
import com.algolab.model.Api.InstrumentInfo;
import com.algolab.model.Api.MarketDataStatus;
import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Reads licensed data that the operator places on disk. Loaded once at startup.
 *
 * Layout of algolab.market-data.csv-dir:
 *   instruments.csv        header: symbol,name,market,currency
 *   SPY_1d.csv             header: timestamp,open,high,low,close,volume   (one file per symbol and interval)
 *
 * Timestamps may be YYYY-MM-DD or ISO-8601 instants. Prices are used exactly as supplied.
 */
@Component
@ConditionalOnProperty(prefix = "algolab.market-data", name = "provider", havingValue = "csv", matchIfMissing = true)
public class CsvMarketDataProvider implements MarketDataProvider {
    private static final Logger log = LoggerFactory.getLogger(CsvMarketDataProvider.class);
    private static final String NAME = "CSV files";

    private record Meta(String symbol, String name, String market, String currency) {}

    private final AppProperties props;
    private volatile Map<String, Meta> instruments = Map.of();
    private volatile Map<String, List<Bar>> series = Map.of();
    private volatile Map<String, List<String>> warnings = Map.of();
    private volatile Instant loadedAt;
    private volatile String problem = "Market data has not been loaded yet.";

    public CsvMarketDataProvider(AppProperties props) {
        this.props = props;
    }

    @PostConstruct
    void load() {
        Path dir = Path.of(props.marketData().csvDir());
        Path index = dir.resolve("instruments.csv");
        if (!Files.isRegularFile(index)) {
            problem = "No instruments.csv was found in " + dir.toAbsolutePath() + ". Add licensed CSV data to enable backtests.";
            log.warn(problem);
            return;
        }
        Map<String, Meta> metas = new TreeMap<>();
        Map<String, List<Bar>> loaded = new HashMap<>();
        Map<String, List<String>> warn = new HashMap<>();
        try {
            for (String line : Files.readAllLines(index)) {
                String[] f = line.split(",", -1);
                if (f.length < 4 || f[0].trim().equalsIgnoreCase("symbol") || f[0].isBlank()) continue;
                Meta m = new Meta(f[0].trim().toUpperCase(Locale.ROOT), f[1].trim(), f[2].trim(), f[3].trim().isEmpty() ? null : f[3].trim());
                metas.put(m.symbol(), m);
            }
            for (Meta m : metas.values()) {
                List<String> w = new ArrayList<>();
                w.add("Prices are used exactly as supplied. AlgoLab does not adjust for splits or dividends.");
                try (Stream<Path> files = Files.list(dir)) {
                    for (Path file : files.sorted().toList()) {
                        String fileName = file.getFileName().toString();
                        if (!fileName.startsWith(m.symbol() + "_") || !fileName.endsWith(".csv")) continue;
                        String interval = fileName.substring(m.symbol().length() + 1, fileName.length() - 4);
                        List<Bar> bars = readBars(file, w, interval);
                        if (!bars.isEmpty()) loaded.put(key(m.symbol(), interval), bars);
                    }
                }
                warn.put(m.symbol(), w);
            }
        } catch (IOException | RuntimeException e) {
            problem = "Market data files could not be read: " + e.getMessage();
            log.error("CSV market data load failed", e);
            return;
        }
        instruments = metas;
        series = loaded;
        warnings = warn;
        loadedAt = Instant.now();
        problem = loaded.isEmpty() ? "instruments.csv was read but no price files matched. Name files SYMBOL_interval.csv." : null;
        log.info("Loaded {} instruments and {} series from {}", metas.size(), loaded.size(), dir.toAbsolutePath());
    }

    private static String key(String symbol, String interval) {
        return symbol + "|" + interval;
    }

    private List<Bar> readBars(Path file, List<String> warn, String interval) throws IOException {
        Map<Instant, Bar> byTime = new TreeMap<>();
        int skipped = 0;
        for (String line : Files.readAllLines(file)) {
            if (line.isBlank()) continue;
            String[] f = line.split(",", -1);
            if (f.length < 5) { skipped++; continue; }
            try {
                Instant ts = parseTimestamp(f[0].trim());
                double o = Double.parseDouble(f[1].trim());
                double h = Double.parseDouble(f[2].trim());
                double l = Double.parseDouble(f[3].trim());
                double c = Double.parseDouble(f[4].trim());
                Double v = f.length > 5 && !f[5].isBlank() ? Double.valueOf(f[5].trim()) : null;
                boolean sane = Stream.of(o, h, l, c).allMatch(x -> Double.isFinite(x) && x > 0) && h >= l && h >= Math.max(o, c) && l <= Math.min(o, c);
                if (!sane) { skipped++; continue; }
                byTime.put(ts, new Bar(ts, o, h, l, c, v));
            } catch (RuntimeException e) {
                if (!f[0].trim().equalsIgnoreCase("timestamp") && !f[0].trim().equalsIgnoreCase("date")) skipped++;
            }
        }
        List<Bar> bars = new ArrayList<>(byTime.values());
        bars.sort(Comparator.comparing(Bar::ts));
        if (skipped > 0) warn.add(interval + ": " + skipped + " malformed or inconsistent rows were skipped.");
        if (interval.equals("1d")) {
            int gaps = 0;
            for (int i = 1; i < bars.size(); i++) {
                if (bars.get(i).ts().getEpochSecond() - bars.get(i - 1).ts().getEpochSecond() > 5 * 86_400L) gaps++;
            }
            if (gaps > 0) warn.add("1d: " + gaps + " gap(s) longer than 5 calendar days between consecutive candles.");
        } else if (!bars.isEmpty()) {
            warn.add(interval + ": gap detection is only performed for daily data.");
        }
        return bars;
    }

    static Instant parseTimestamp(String s) {
        if (s.matches("\\d{4}-\\d{2}-\\d{2}")) return LocalDate.parse(s).atStartOfDay(ZoneOffset.UTC).toInstant();
        try {
            return Instant.parse(s);
        } catch (RuntimeException e) {
            try {
                return OffsetDateTime.parse(s).toInstant();
            } catch (RuntimeException e2) {
                return LocalDateTime.parse(s.replace(' ', 'T')).toInstant(ZoneOffset.UTC);
            }
        }
    }

    private static LocalDate dateOf(Bar b) {
        return b.ts().atZone(ZoneOffset.UTC).toLocalDate();
    }

    private InstrumentInfo info(Meta m) {
        List<String> intervals = new ArrayList<>();
        LocalDate start = null;
        LocalDate end = null;
        for (Map.Entry<String, List<Bar>> e : series.entrySet()) {
            if (!e.getKey().startsWith(m.symbol() + "|")) continue;
            intervals.add(e.getKey().substring(m.symbol().length() + 1));
            LocalDate s = dateOf(e.getValue().get(0));
            LocalDate t = dateOf(e.getValue().get(e.getValue().size() - 1));
            if (start == null || s.isBefore(start)) start = s;
            if (end == null || t.isAfter(end)) end = t;
        }
        intervals.sort(Comparator.naturalOrder());
        return new InstrumentInfo(m.symbol(), m.name(), m.market(), m.currency(), NAME, intervals,
                start == null ? null : start.toString(), end == null ? null : end.toString(), warnings.getOrDefault(m.symbol(), List.of()));
    }

    @Override
    public String name() {
        return NAME;
    }

    @Override
    public List<InstrumentInfo> search(String query) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        return instruments.values().stream()
                .filter(m -> q.isEmpty() || m.symbol().toLowerCase(Locale.ROOT).contains(q) || m.name().toLowerCase(Locale.ROOT).contains(q))
                .limit(100).map(this::info).toList();
    }

    @Override
    public Optional<InstrumentInfo> find(String symbol) {
        return Optional.ofNullable(symbol).map(s -> instruments.get(s.trim().toUpperCase(Locale.ROOT))).map(this::info);
    }

    @Override
    public Optional<DateRange> coverage(String symbol, String interval) {
        List<Bar> bars = series.get(key(symbol.toUpperCase(Locale.ROOT), interval));
        if (bars == null || bars.isEmpty()) return Optional.empty();
        return Optional.of(new DateRange(dateOf(bars.get(0)), dateOf(bars.get(bars.size() - 1))));
    }

    @Override
    public List<Bar> bars(String symbol, String interval, LocalDate from, LocalDate to) {
        List<Bar> bars = series.getOrDefault(key(symbol.toUpperCase(Locale.ROOT), interval), List.of());
        return bars.stream().filter(b -> {
            LocalDate d = dateOf(b);
            return (from == null || !d.isBefore(from)) && (to == null || !d.isAfter(to));
        }).toList();
    }

    @Override
    public MarketDataStatus status() {
        boolean connected = problem == null && !instruments.isEmpty();
        return new MarketDataStatus(connected, NAME, loadedAt == null ? null : loadedAt.toString(),
                connected ? "Data loaded from files at startup. It is historical and not live." : problem);
    }
}
