package com.algolab.marketdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.junit.jupiter.api.Test;

class YahooNseMarketDataProviderTest {
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    @Test
    void cleanSymbolStripsSuffixAndUppercases() {
        assertEquals("RELIANCE", YahooNseMarketDataProvider.cleanSymbol("reliance.ns"));
        assertEquals("TCS", YahooNseMarketDataProvider.cleanSymbol(" tcs "));
        assertEquals("", YahooNseMarketDataProvider.cleanSymbol(null));
    }

    @Test
    void lastCompletedTradingWeekdayAccountsForMarketCloseAndWeekends() {
        // Wednesday 10:00 IST (before 15:45 close buffer) -> Tuesday
        ZonedDateTime wedMorning = ZonedDateTime.of(2026, 12, 2, 10, 0, 0, 0, IST);
        assertEquals(LocalDate.of(2026, 12, 1), YahooNseMarketDataProvider.lastCompletedTradingWeekday(wedMorning));

        // Wednesday 16:00 IST (after 15:45 close buffer) -> Wednesday
        ZonedDateTime wedEvening = ZonedDateTime.of(2026, 12, 2, 16, 0, 0, 0, IST);
        assertEquals(LocalDate.of(2026, 12, 2), YahooNseMarketDataProvider.lastCompletedTradingWeekday(wedEvening));

        // Sunday -> Friday
        ZonedDateTime sunday = ZonedDateTime.of(2026, 12, 6, 12, 0, 0, 0, IST);
        assertEquals(LocalDate.of(2026, 12, 4), YahooNseMarketDataProvider.lastCompletedTradingWeekday(sunday));

        // Monday 09:30 IST -> Friday (rolls back from Sunday)
        ZonedDateTime monMorning = ZonedDateTime.of(2026, 12, 7, 9, 30, 0, 0, IST);
        assertEquals(LocalDate.of(2026, 12, 4), YahooNseMarketDataProvider.lastCompletedTradingWeekday(monMorning));
    }

    @Test
    void isClosedBarExcludesCurrentlyForming15mCandle() {
        Instant now = Instant.parse("2026-12-04T04:10:00Z"); // 09:40 IST
        LocalDate cutoff = LocalDate.of(2026, 12, 3);
        // 09:15-09:30 IST candle is closed
        assertTrue(YahooNseMarketDataProvider.isClosedBar(Instant.parse("2026-12-04T03:45:00Z"), "15m", now, cutoff));
        // 09:30-09:45 IST candle is still forming at 09:40 IST
        assertFalse(YahooNseMarketDataProvider.isClosedBar(Instant.parse("2026-12-04T04:00:00Z"), "15m", now, cutoff));
        // Exactly at 09:45:00 IST, 09:30-09:45 IST candle is closed
        assertTrue(YahooNseMarketDataProvider.isClosedBar(Instant.parse("2026-12-04T04:00:00Z"), "15m",
                Instant.parse("2026-12-04T04:15:00Z"), cutoff));
    }
}
