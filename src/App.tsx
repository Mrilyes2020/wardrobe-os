import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";
import { AppLayout } from "@/components/layout/AppLayout";
import { Skeleton } from "@/components/ui/skeleton";

const LoginPage = lazy(() => import("@/pages/LoginPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const WardrobePage = lazy(() => import("@/pages/WardrobePage"));
const NewClothingPage = lazy(() => import("@/pages/NewClothingPage"));
const ClothingDetailPage = lazy(() => import("@/pages/ClothingDetailPage"));
const OutfitsPage = lazy(() => import("@/pages/OutfitsPage"));
const WearingPage = lazy(() => import("@/pages/WearingPage"));
const LaundryPage = lazy(() => import("@/pages/LaundryPage"));
const TravelPage = lazy(() => import("@/pages/TravelPage"));
const FavoritesPage = lazy(() => import("@/pages/FavoritesPage"));
const HistoryPage = lazy(() => import("@/pages/HistoryPage"));
const StatisticsPage = lazy(() => import("@/pages/StatisticsPage"));
const ShoppingPage = lazy(() => import("@/pages/ShoppingPage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const HelpPage = lazy(() => import("@/pages/HelpPage"));

function PageFallback() {
  return (
    <div className="space-y-4 py-2" aria-busy="true" aria-label="جاري تحميل الصفحة">
      <Skeleton className="h-8 w-48 rounded-lg" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-48 w-full rounded-2xl" />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/wardrobe" element={<WardrobePage />} />
            <Route path="/wardrobe/new" element={<NewClothingPage />} />
            <Route path="/wardrobe/:id" element={<ClothingDetailPage />} />
            <Route path="/outfits" element={<OutfitsPage />} />
            <Route path="/wearing" element={<WearingPage />} />
            <Route path="/laundry" element={<LaundryPage />} />
            <Route path="/travel" element={<TravelPage />} />
            <Route path="/favorites" element={<FavoritesPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/statistics" element={<StatisticsPage />} />
            <Route path="/shopping" element={<ShoppingPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={<HelpPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}
