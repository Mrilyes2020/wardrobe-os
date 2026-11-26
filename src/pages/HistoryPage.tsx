import { useState } from "react";
import { Link } from "react-router-dom";
import { Activity, History } from "lucide-react";
import { ClothingImage } from "@/components/common/ClothingImage";
import { EmptyState } from "@/components/common/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useActivityLogs, useWearHistory } from "@/hooks/useHistory";
import {
  ACTION_SOURCE_LABELS,
  ACTIVITY_ACTION_LABELS,
  CATEGORY_MAP,
} from "@/lib/constants";
import { formatArabicDateTime, formatRelativeTimeArabic as formatArabicRelativeTime } from "@/lib/utils";
import type { ActivityActionType, Occasion } from "@/types/wardrobe";

export default function HistoryPage() {
  const [actionType, setActionType] = useState<ActivityActionType | "all">(
    "all"
  );
  const { data: wearHistory = [], isLoading: wearLoading } = useWearHistory({
    limit: 100,
  });
  const { data: logs = [], isLoading: logsLoading } = useActivityLogs({
    limit: 100,
    actionType,
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">السجل والنشاط</h1>
        <p className="text-sm text-muted-foreground">
          متابعة تاريخ ارتداء الملابس وجميع العمليات المسجلة من الموقع أو التلغرام.
        </p>
      </div>

      <Tabs defaultValue="wear" dir="rtl">
        <TabsList>
          <TabsTrigger value="wear">سجل الارتداء ({wearHistory.length})</TabsTrigger>
          <TabsTrigger value="activity">سجل العمليات ({logs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="wear" className="mt-4 space-y-3">
          {wearLoading ? (
            <Skeleton className="h-40 w-full rounded-2xl" />
          ) : wearHistory.length === 0 ? (
            <EmptyState
              icon={History}
              title="لا يوجد سجل ارتداء بعد"
              description="كل مرة تسجل فيها ارتداء قطعة أو طقم ستظهر هنا."
            />
          ) : (
            wearHistory.map((entry) => (
              <Card key={entry.id}>
                <CardContent className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ClothingImage
                      imagePath={entry.clothing?.image_path}
                      imageUrl={entry.clothing?.image_url}
                      alt={entry.clothing?.name ?? "قطعة"}
                      itemType={entry.clothing?.item_type}
                      color={entry.clothing?.color}
                      size="sm"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <Link
                        to={`/wardrobe/${entry.clothing_id}`}
                        className="font-semibold text-sm truncate block hover:underline"
                      >
                        {entry.clothing?.name ?? "قطعة محذوفة"}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {formatArabicDateTime(entry.worn_at)}
                        {entry.occasion
                          ? ` • ${CATEGORY_MAP[entry.occasion as Occasion]?.label ?? entry.occasion}`
                          : ""}
                      </div>
                    </div>
                  </div>
                  <Badge
                    variant={
                      entry.final_status === "dirty"
                        ? "dirty"
                        : entry.final_status === "clean"
                          ? "clean"
                          : "wearing"
                    }
                  >
                    {entry.final_status === "dirty"
                      ? "انتهت متسخة"
                      : entry.final_status === "clean"
                        ? "انتهت نظيفة"
                        : "أرتديها الآن"}
                  </Badge>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="activity" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <Select
              value={actionType}
              onValueChange={(v) =>
                setActionType(v as ActivityActionType | "all")
              }
            >
              <SelectTrigger className="w-48">
                <SelectValue placeholder="نوع العملية" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع العمليات</SelectItem>
                {(
                  Object.entries(ACTIVITY_ACTION_LABELS) as Array<
                    [ActivityActionType, string]
                  >
                ).map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {logsLoading ? (
            <Skeleton className="h-40 w-full rounded-2xl" />
          ) : logs.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="لا توجد عمليات مسجلة"
              description="ستظهر هنا كل الإضافات والتعديلات وعمليات الغسيل والسفر."
            />
          ) : (
            <Card>
              <CardContent className="p-4 divide-y">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-medium">{log.summary}</div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Badge variant="outline" className="text-[10px]">
                          {ACTIVITY_ACTION_LABELS[log.action_type] ??
                            log.action_type}
                        </Badge>
                        <span>
                          عبر {ACTION_SOURCE_LABELS[log.source] ?? log.source}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {formatArabicRelativeTime(log.created_at)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
