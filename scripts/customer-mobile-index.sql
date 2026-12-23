-- Separate, operator-reviewed change. Run outside a transaction after checking duplicate counts.
CREATE UNIQUE INDEX CONCURRENTLY "Customer_canonical_mobile_key" ON "Customer" ((
  CASE
    WHEN regexp_replace(mobile, '[[:space:]().-]', '', 'g') ~ '^0[0-9]{10}$'
      THEN '+91' || right(regexp_replace(mobile, '[[:space:]().-]', '', 'g'), 10)
    WHEN regexp_replace(mobile, '[[:space:]().-]', '', 'g') ~ '^[0-9]{10}$'
      THEN '+91' || regexp_replace(mobile, '[[:space:]().-]', '', 'g')
    WHEN left(regexp_replace(mobile, '[[:space:]().-]', '', 'g'), 1) = '+'
      THEN regexp_replace(mobile, '[[:space:]().-]', '', 'g')
    ELSE '+' || regexp_replace(mobile, '[[:space:]().-]', '', 'g')
  END
));
