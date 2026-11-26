import { Link } from "react-router-dom";
import { BarChart3 } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useWardrobeStatistics } from "@/hooks/useHistory";
import { useOutfits } from "@/hooks/useOutfits";
import { ITEM_TYPE_MAP, LOCATION_MAP } from "@/lib/constants";
import type { ClothingLocation } from "@/types/wardrobe";

export default function StatisticsPage() {
  const { data: stats, isLoading } = useWardrobeStatistics();
  const { data: outfits = [] } = useOutfits();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-44" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
        <Skeleton className="h-60 rounded-2xl" />
      </div>
    );
  }

  if (!stats || stats.totalItems === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="لا توجد بيانات إحصائية بعد"
        description="أضف ملابسك وسجّل استخدامك اليومي لتظهر لك إحصائيات حقيقية."
      />
    );
  }

  const maxWeekly = Math.max(
    1,
    ...stats.weeklyActivity.map((b) => b.wearsCount)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">الإحصائيات</h1>
        <p className="text-sm text-muted-foreground">
          أرقام حقيقية مبنية على خزانتك وسجلات الارتداء والغسيل.
        </p>
      </div>

      {/* Top KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">إجمالي الملابس</div>
            <div className="text-2xl font-bold tabular-nums mt-1">
              {stats.totalItems}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">إجمالي مرات اللبس</div>
            <div className="text-2xl font-bold tabular-nums mt-1">
              {stats.totalWears}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">إجمالي مرات الغسيل</div>
            <div className="text-2xl font-bold tabular-nums mt-1">
              {stats.totalWashes}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">الأطقم المحفوظة</div>
            <div className="text-2xl font-bold tabular-nums mt-1">
              {outfits.length}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Distribution by Location & Type */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">توزيع الملابس حسب الموقع</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(
              Object.entries(stats.countsByLocation) as Array<
                [ClothingLocation, number]
              >
            ).map(([loc, count]) => {
              const pct = Math.round((count / stats.totalItems) * 100);
              return (
                <div key={loc} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{LOCATION_MAP[loc]?.label ?? loc}</span>
                    <span className="tabular-nums font-semibold">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <Progress value={pct} />
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">عدد الملابس حسب النوع</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {stats.countsByType
              .filter((t) => t.count > 0)
              .map((t) => {
                const meta = ITEM_TYPE_MAP[t.item_type];
                return (
                  <div
                    key={t.item_type}
                    className="flex items-center justify-between text-sm border-b last:border-b-0 pb-2 last:pb-0"
                  >
                    <span>
                      {meta?.emoji} {meta?.label ?? t.item_type}
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <Badge variant="clean">{t.clean_count} نظيفة</Badge>
                      <Badge variant="outline" className="tabular-nums">
                        {t.count} إجمالاً
                      </Badge>
                    </div>
                  </div>
                );
              })}
          </CardContent>
        </Card>
      </div>

      {/* Most Worn, Least Worn, Not Worn Recently */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">الأكثر ارتداءً</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {stats.topWorn.map((item) => (
              <Link
                key={item.id}
                to={`/wardrobe/${item.id}`}
                className="flex items-center justify-between text-sm hover:underline"
              >
                <span className="truncate">{item.name}</span>
                <Badge variant="secondary" className="tabular-nums">
                  {item.total_wears} مرة
                </Badge>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">الأقل ارتداءً</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {stats.leastWorn.map((item) => (
              <Link
                key={item.id}
                to={`/wardrobe/${item.id}`}
                className="flex items-center justify-between text-sm hover:underline"
              >
                <span className="truncate">{item.name}</span>
                <Badge variant="outline" className="tabular-nums">
                  {item.total_wears} مرة
                </Badge>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">لم أرتدها منذ مدة</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {stats.notWornRecently.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                جميع ملابسك مستخدمة بانتظام.
              </p>
            ) : (
              stats.notWornRecently.map((item) => (
                <Link
                  key={item.id}
                  to={`/wardrobe/${item.id}`}
                  className="block text-sm truncate hover:underline"
                >
                  {item.name}
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Weekly Activity */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">النشاط الأسبوعي</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {stats.weeklyActivity.map((bucket) => (
            <div key={bucket.key} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span>{bucket.label}</span>
                <span className="tabular-nums">{bucket.wearsCount} لبسات</span>
              </div>
              <Progress value={(bucket.wearsCount / maxWeekly) * 100} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
