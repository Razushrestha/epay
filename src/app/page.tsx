import { CuriosityRow } from "@/components/home/CuriosityRow";
import { DealsRow } from "@/components/home/DealsRow";
import { HeroSection } from "@/components/home/HeroSection";
import { LatestListings } from "@/components/home/LatestListings";
import { LeaderboardAd } from "@/components/home/LeaderboardAd";
import { ShopByBrand } from "@/components/home/ShopByBrand";
import { TrustBar } from "@/components/home/TrustBar";
import { SiteFooter } from "@/components/SiteFooter";
import { CmsBanners } from "@/components/home/CmsBanners";
import { RecentlyViewed } from "@/components/browse/RecentlyViewed";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-white pb-2">
      <HeroSection />
      <CuriosityRow />
      <ShopByBrand />
      <CmsBanners />
      <DealsRow />
      <LeaderboardAd />
      <LatestListings />
      <LeaderboardAd position="home_listings" />
      <RecentlyViewed />
      <TrustBar />
      <LeaderboardAd position="home_trust" />
      <SiteFooter />
    </main>
  );
}
