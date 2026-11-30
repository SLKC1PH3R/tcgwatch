-- Commandes et précommandes de scellé en cours.
CREATE TABLE "ProductOrder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "shipping" DECIMAL(10,2),
    "store" TEXT,
    "preorder" BOOLEAN NOT NULL DEFAULT false,
    "orderedAt" DATE NOT NULL,
    "expectedAt" DATE,
    "shippedAt" DATE,
    "trackingUrl" TEXT,
    "notes" TEXT,
    "receivedAt" TIMESTAMP(3),
    "collectionItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductOrder_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProductOrder_userId_receivedAt_idx" ON "ProductOrder"("userId", "receivedAt");
CREATE INDEX "ProductOrder_productId_idx" ON "ProductOrder"("productId");

ALTER TABLE "ProductOrder" ADD CONSTRAINT "ProductOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductOrder" ADD CONSTRAINT "ProductOrder_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
