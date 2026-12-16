-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "reviewEmailResendCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "product_reviews" ADD COLUMN     "adminNotes" TEXT,
ADD COLUMN     "isFeatured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isHidden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "moderatedAt" TIMESTAMP(3),
ADD COLUMN     "moderatedById" TEXT,
ADD COLUMN     "moderationReason" TEXT;

-- CreateIndex
CREATE INDEX "product_reviews_productId_isHidden_createdAt_idx" ON "product_reviews"("productId", "isHidden", "createdAt");

-- CreateIndex
CREATE INDEX "product_reviews_isHidden_isFeatured_createdAt_idx" ON "product_reviews"("isHidden", "isFeatured", "createdAt");

-- CreateIndex
CREATE INDEX "product_reviews_rating_idx" ON "product_reviews"("rating");

-- CreateIndex
CREATE INDEX "product_reviews_moderatedById_idx" ON "product_reviews"("moderatedById");

-- AddForeignKey
ALTER TABLE "product_reviews" ADD CONSTRAINT "product_reviews_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
