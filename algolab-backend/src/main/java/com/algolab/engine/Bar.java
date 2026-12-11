package com.algolab.engine;

import java.time.Instant;

/** One completed price bar. Prices are used exactly as supplied by the data provider. */
public record Bar(Instant ts, double open, double high, double low, double close, Double volume) {}
