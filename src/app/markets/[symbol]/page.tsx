import { InstrumentDetail } from "@/components/trade";

/**
 * Server shell only: it resolves the route param, and everything below it is
 * client-side because the whole page is live market data.
 */
export default async function InstrumentPage({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const { symbol } = await params;
  return <InstrumentDetail symbol={decodeURIComponent(symbol).toUpperCase()} />;
}
