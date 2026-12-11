package com.algolab.marketdata;

import com.algolab.engine.Bar;
import com.algolab.model.Api.InstrumentInfo;
import com.algolab.model.Api.MarketDataStatus;
import com.algolab.web.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Fetches real historical daily OHLCV data for NSE-listed stocks from Yahoo Finance (.NS tickers).
 * Free, no API key required. Results are cached in memory per symbol to avoid rate limits.
 * Never invents data or falls back to sample data on error.
 */
@Component
@ConditionalOnProperty(prefix = "algolab.market-data", name = "provider", havingValue = "yahoo-nse")
public class YahooNseMarketDataProvider implements MarketDataProvider {
    private static final Logger log = LoggerFactory.getLogger(YahooNseMarketDataProvider.class);
    private static final String PROVIDER_NAME = "Yahoo Finance (NSE)";
    private static final String USER_AGENT = "Mozilla/5.0 (compatible; AlgoLabAI/1.0)";
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final LocalTime MARKET_CLOSE_BUFFER = LocalTime.of(15, 45);
    private static final Duration CACHE_TTL = Duration.ofMinutes(15);
    private static final Duration BAR_15M = Duration.ofMinutes(15);
    private static final List<String> SUPPORTED_INTERVALS = List.of("1d", "15m");

    private static final Map<String, String> POPULAR_NSE = new LinkedHashMap<>();
    static {
        POPULAR_NSE.put("RELIANCE", "Reliance Industries Limited");
        POPULAR_NSE.put("TCS", "Tata Consultancy Services Limited");
        POPULAR_NSE.put("HDFCBANK", "HDFC Bank Limited");
        POPULAR_NSE.put("INFY", "Infosys Limited");
        POPULAR_NSE.put("ICICIBANK", "ICICI Bank Limited");
        POPULAR_NSE.put("SBIN", "State Bank of India");
        POPULAR_NSE.put("ITC", "ITC Limited");
        POPULAR_NSE.put("BHARTIARTL", "Bharti Airtel Limited");
        POPULAR_NSE.put("LT", "Larsen & Toubro Limited");
        POPULAR_NSE.put("HINDUNILVR", "Hindustan Unilever Limited");
    }

    private record CachedSeries(InstrumentInfo info, List<Bar> bars, Instant fetchedAt) {
        boolean isFresh(Instant now) {
            return fetchedAt.plus(CACHE_TTL).isAfter(now);
        }
    }

    private final HttpClient http;
    private final ObjectMapper mapper;
    private final ConcurrentHashMap<String, CachedSeries> cache = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, String> knownNames = new ConcurrentHashMap<>(POPULAR_NSE);
    private volatile Instant lastSuccessfulFetch;
    private volatile String lastError;

    public YahooNseMarketDataProvider(ObjectMapper mapper) {
        this.mapper = mapper;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    @Override
    public String name() {
        return PROVIDER_NAME;
    }

    /**
     * Returns the most recent completed NSE weekday in IST.
     * Actual exchange holidays are additionally excluded by the trading-day bars returned by Yahoo Finance.
     */
    public static LocalDate lastCompletedTradingWeekday(ZonedDateTime nowIst) {
        LocalDate d = nowIst.toLocalDate();
        if (nowIst.toLocalTime().isBefore(MARKET_CLOSE_BUFFER)) {
            d = d.minusDays(1);
        }
        return switch (d.getDayOfWeek()) {
            case SATURDAY -> d.minusDays(1);
            case SUNDAY -> d.minusDays(2);
            default -> d;
        };
    }

    static String cacheKey(String clean, String interval) {
        return clean + ":" + interval;
    }

    static boolean isSupportedInterval(String interval) {
        return "1d".equals(interval) || "15m".equals(interval);
    }

    static boolean isClosedBar(Instant barStart, String interval, Instant now, LocalDate dailyCutoff) {
        if ("15m".equals(interval)) {
            return !barStart.plus(BAR_15M).isAfter(now);
        }
        LocalDate tradeDate = barStart.atZone(IST).toLocalDate();
        return !tradeDate.isAfter(dailyCutoff);
    }

    static String cleanSymbol(String raw) {
        if (raw == null) return "";
        String s = raw.trim().toUpperCase(Locale.ROOT);
        if (s.endsWith(".NS")) s = s.substring(0, s.length() - 3);
        return s;
    }

    @Override
    public List<InstrumentInfo> search(String query) {
        String q = query == null ? "" : query.trim();
        if (q.isEmpty()) {
            List<InstrumentInfo> out = new ArrayList<>();
            for (Map.Entry<String, String> e : POPULAR_NSE.entrySet()) {
                CachedSeries cached = cache.get(cacheKey(e.getKey(), "1d"));
                out.add(cached != null ? cached.info() : placeholderInfo(e.getKey(), e.getValue()));
            }
            return out;
        }

        String encoded = URLEncoder.encode(q, StandardCharsets.UTF_8);
        String url = "https://query1.finance.yahoo.com/v1/finance/search?q=" + encoded
                + "&quotesCount=20&newsCount=0&enableFuzzyQuery=false";
        try {
            JsonNode root = getJson(url);
            JsonNode quotes = root.path("quotes");
            Map<String, InstrumentInfo> results = new LinkedHashMap<>();
            if (quotes.isArray()) {
                for (JsonNode item : quotes) {
                    String sym = item.path("symbol").asText("");
                    String exchange = item.path("exchange").asText("");
                    String quoteType = item.path("quoteType").asText("");
                    if (!sym.endsWith(".NS") && !"NSI".equalsIgnoreCase(exchange)) continue;
                    if (!quoteType.isEmpty() && !"EQUITY".equalsIgnoreCase(quoteType) && !"ETF".equalsIgnoreCase(quoteType)
                            && !"INDEX".equalsIgnoreCase(quoteType)) continue;
                    String clean = cleanSymbol(sym);
                    if (clean.isEmpty()) continue;
                    String name = firstNonBlank(item.path("longname").asText(null),
                            item.path("shortname").asText(null), clean);
                    knownNames.putIfAbsent(clean, name);
                    CachedSeries cached = cache.get(cacheKey(clean, "1d"));
                    results.put(clean, cached != null ? cached.info() : placeholderInfo(clean, name));
                }
            }
            if (results.isEmpty()) {
                String maybeSym = cleanSymbol(q);
                if (maybeSym.matches("^[A-Z0-9.\\-]{1,20}$")) {
                    find(maybeSym).ifPresent(info -> results.put(info.symbol(), info));
                }
            }
            lastSuccessfulFetch = Instant.now();
            lastError = null;
            return new ArrayList<>(results.values());
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            lastError = "NSE symbol search failed: " + e.getMessage();
            log.warn("Yahoo Finance search failed for '{}': {}", q, e.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Could not search NSE stocks from Yahoo Finance. Try again shortly.");
        }
    }

    @Override
    public Optional<InstrumentInfo> find(String symbol) {
        return find(symbol, "1d");
    }

    @Override
    public Optional<InstrumentInfo> find(String symbol, String interval) {
        if (!isSupportedInterval(interval)) return Optional.empty();
        String clean = cleanSymbol(symbol);
        if (clean.isEmpty()) return Optional.empty();
        try {
            CachedSeries series = getOrFetch(clean, interval);
            return series.bars().isEmpty() ? Optional.empty() : Optional.of(series.info());
        } catch (ApiException e) {
            if (e.status() == HttpStatus.NOT_FOUND) return Optional.empty();
            throw e;
        }
    }

    @Override
    public Optional<DateRange> coverage(String symbol, String interval) {
        if (!isSupportedInterval(interval)) return Optional.empty();
        String clean = cleanSymbol(symbol);
        if (clean.isEmpty()) return Optional.empty();
        CachedSeries series = getOrFetch(clean, interval);
        if (series.bars().isEmpty()) return Optional.empty();
        LocalDate start = dateOf(series.bars().get(0), interval);
        LocalDate end = dateOf(series.bars().get(series.bars().size() - 1), interval);
        return Optional.of(new DateRange(start, end));
    }

    @Override
    public List<Bar> bars(String symbol, String interval, LocalDate from, LocalDate to) {
        if (!isSupportedInterval(interval)) return List.of();
        String clean = cleanSymbol(symbol);
        if (clean.isEmpty()) return List.of();
        List<Bar> all = getOrFetch(clean, interval).bars();
        if (from == null && to == null) return all;
        return all.stream().filter(b -> {
            LocalDate d = dateOf(b, interval);
            return (from == null || !d.isBefore(from)) && (to == null || !d.isAfter(to));
        }).toList();
    }

    @Override
    public MarketDataStatus status() {
        String msg = lastError != null ? lastError
                : "Connected to Yahoo Finance for NSE (.NS) daily (1d) and 15-minute (~60-day) historical data.";
        return new MarketDataStatus(lastError == null, PROVIDER_NAME,
                lastSuccessfulFetch == null ? null : lastSuccessfulFetch.toString(), msg);
    }

    private CachedSeries getOrFetch(String clean, String interval) {
        Instant now = Instant.now();
        String key = cacheKey(clean, interval);
        CachedSeries existing = cache.get(key);
        if (existing != null && existing.isFresh(now)) {
            return existing;
        }
        CachedSeries fetched = fetchFromYahoo(clean, interval);
        cache.put(key, fetched);
        return fetched;
    }

    private CachedSeries fetchFromYahoo(String clean, String interval) {
        String yahooTicker = clean + ".NS";
        String queryParams = "15m".equals(interval)
                ? "interval=15m&range=60d"
                : "interval=1d&period1=0&period2=" + Instant.now().plus(Duration.ofDays(1)).getEpochSecond();
        String url = "https://query1.finance.yahoo.com/v8/finance/chart/"
                + URLEncoder.encode(yahooTicker, StandardCharsets.UTF_8)
                + "?" + queryParams;
        try {
            JsonNode root = getJson(url);
            JsonNode chart = root.path("chart");
            JsonNode err = chart.path("error");
            if (!err.isMissingNode() && !err.isNull()) {
                String desc = err.path("description").asText("No data returned.");
                throw new ApiException(HttpStatus.NOT_FOUND, "No NSE data found for " + clean + ": " + desc);
            }
            JsonNode results = chart.path("result");
            if (!results.isArray() || results.isEmpty()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "No NSE data found for " + clean + ".");
            }
            JsonNode res = results.get(0);
            JsonNode meta = res.path("meta");
            String name = firstNonBlank(meta.path("longName").asText(null),
                    meta.path("shortName").asText(null), knownNames.getOrDefault(clean, clean));
            knownNames.put(clean, name);
            String currency = firstNonBlank(meta.path("currency").asText(null), "INR");

            JsonNode timestamps = res.path("timestamp");
            JsonNode quote = res.path("indicators").path("quote");
            if (!timestamps.isArray() || !quote.isArray() || quote.isEmpty()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "No historical " + interval + " bars available for " + clean + ".");
            }
            JsonNode q0 = quote.get(0);
            JsonNode opens = q0.path("open");
            JsonNode highs = q0.path("high");
            JsonNode lows = q0.path("low");
            JsonNode closes = q0.path("close");
            JsonNode volumes = q0.path("volume");

            Instant now = Instant.now();
            LocalDate cutoff = lastCompletedTradingWeekday(ZonedDateTime.now(IST));
            Map<Instant, Bar> byTs = new TreeMap<>();
            int skipped = 0;

            for (int i = 0; i < timestamps.size(); i++) {
                long epochSec = timestamps.get(i).asLong(-1);
                if (epochSec <= 0) continue;
                Instant rawStart = Instant.ofEpochSecond(epochSec);
                if (!isClosedBar(rawStart, interval, now, cutoff)) continue;

                Double o = numOrNull(opens.get(i));
                Double h = numOrNull(highs.get(i));
                Double l = numOrNull(lows.get(i));
                Double c = numOrNull(closes.get(i));
                Double v = volumes.isArray() && i < volumes.size() ? numOrNull(volumes.get(i)) : null;

                if (o == null || h == null || l == null || c == null || o <= 0 || h <= 0 || l <= 0 || c <= 0
                        || h < l || h < Math.max(o, c) || l > Math.min(o, c)) {
                    skipped++;
                    continue;
                }
                Instant barTs = "15m".equals(interval)
                        ? rawStart
                        : rawStart.atZone(IST).toLocalDate().atStartOfDay(ZoneOffset.UTC).toInstant();
                byTs.put(barTs, new Bar(barTs, o, h, l, c, v));
            }

            List<Bar> bars = new ArrayList<>(byTs.values());
            bars.sort(Comparator.comparing(Bar::ts));
            if (bars.isEmpty()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "No completed " + interval + " trading bars found for " + clean + ".");
            }

            String startStr = dateOf(bars.get(0), interval).toString();
            String endStr = dateOf(bars.get(bars.size() - 1), interval).toString();
            List<String> warnings = new ArrayList<>();
            if ("15m".equals(interval)) {
                warnings.add("Historical 15-minute OHLCV fetched from Yahoo Finance (" + yahooTicker + ", ~60-day intraday limit). Latest closed candle: " + endStr + ".");
            } else {
                warnings.add("Historical daily OHLCV fetched from Yahoo Finance (" + yahooTicker + "). Latest completed trading day: " + endStr + ".");
            }
            if (skipped > 0) {
                warnings.add(skipped + " incomplete or inconsistent bar(s) were excluded.");
            }

            InstrumentInfo info = new InstrumentInfo(clean, name, "NSE", currency, PROVIDER_NAME,
                    SUPPORTED_INTERVALS, startStr, endStr, warnings);
            lastSuccessfulFetch = Instant.now();
            lastError = null;
            return new CachedSeries(info, bars, lastSuccessfulFetch);
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            lastError = "Failed to fetch NSE data for " + clean + " (" + interval + "): " + e.getMessage();
            log.warn("Yahoo Finance chart fetch failed for {} ({}): {}", yahooTicker, interval, e.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Could not fetch historical " + interval + " data for " + clean + " from Yahoo Finance.");
        }
    }

    private JsonNode getJson(String url) throws IOException, InterruptedException {
        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(15))
                .header("User-Agent", USER_AGENT)
                .header("Accept", "application/json")
                .GET()
                .build();
        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() == 404) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Symbol not found on NSE.");
        }
        if (resp.statusCode() == 429) {
            lastError = "Yahoo Finance rate limit reached. Wait a moment and try again.";
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, lastError);
        }
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            lastError = "Yahoo Finance returned HTTP " + resp.statusCode() + ".";
            throw new ApiException(HttpStatus.BAD_GATEWAY, lastError);
        }
        return mapper.readTree(resp.body());
    }

    private InstrumentInfo placeholderInfo(String symbol, String name) {
        String latestWeekday = lastCompletedTradingWeekday(ZonedDateTime.now(IST)).toString();
        return new InstrumentInfo(symbol, name, "NSE", "INR", PROVIDER_NAME,
                SUPPORTED_INTERVALS, null, latestWeekday,
                List.of("Select this stock to load its full historical coverage from Yahoo Finance."));
    }

    private static LocalDate dateOf(Bar b, String interval) {
        return "15m".equals(interval)
                ? b.ts().atZone(IST).toLocalDate()
                : b.ts().atZone(ZoneOffset.UTC).toLocalDate();
    }

    private static Double numOrNull(JsonNode n) {
        if (n == null || n.isNull() || !n.isNumber()) return null;
        double v = n.asDouble();
        return Double.isFinite(v) ? v : null;
    }

    private static String firstNonBlank(String... vals) {
        for (String v : vals) {
            if (v != null && !v.isBlank()) return v.trim();
        }
        return "";
    }
}
