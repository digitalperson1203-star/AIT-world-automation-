CREATE TABLE "Franchisee" (
  "code" TEXT PRIMARY KEY,
  "city" TEXT NOT NULL
);

ALTER TABLE "Engineer" ADD COLUMN "franchiseeCode" TEXT
  REFERENCES "Franchisee"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
