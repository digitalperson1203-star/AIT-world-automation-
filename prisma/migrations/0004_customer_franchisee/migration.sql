ALTER TABLE "Franchisee" ADD COLUMN "name" TEXT;
ALTER TABLE "Customer" ADD COLUMN "franchiseeCode" TEXT
  REFERENCES "Franchisee"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Customer_franchiseeCode_idx" ON "Customer"("franchiseeCode");
