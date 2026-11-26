import { useState } from "react";
import { BookOpen, HelpCircle, Terminal, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BOT_COMMANDS_REFERENCE,
  HELP_FAQS as HELP_FAQ_ITEMS,
  HELP_GUIDE_SECTIONS,
  HELP_TROUBLESHOOTING as HELP_TROUBLESHOOTING_ITEMS,
} from "@/lib/help-content";

export default function HelpPage() {
  const [selectedSectionId, setSelectedSectionId] = useState(
    HELP_GUIDE_SECTIONS[0]?.id ?? "quick-start"
  );

  const activeSection =
    HELP_GUIDE_SECTIONS.find((s) => s.id === selectedSectionId) ??
    HELP_GUIDE_SECTIONS[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          مركز المساعدة — Wardrobe OS
        </h1>
        <p className="text-sm text-muted-foreground">
          الدليل الكامل لاستخدام خزانتك الذكية وبوت التلغرام بين بومرداس وبوسعادة.
        </p>
      </div>

      <Tabs defaultValue="guide" dir="rtl">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="guide" className="gap-1.5">
            <BookOpen className="h-4 w-4" />
            <span>دليل الاستخدام</span>
          </TabsTrigger>
          <TabsTrigger value="commands" className="gap-1.5">
            <Terminal className="h-4 w-4" />
            <span>أوامر التلغرام</span>
          </TabsTrigger>
          <TabsTrigger value="faq" className="gap-1.5">
            <HelpCircle className="h-4 w-4" />
            <span>الأسئلة الشائعة</span>
          </TabsTrigger>
          <TabsTrigger value="troubleshooting" className="gap-1.5">
            <Wrench className="h-4 w-4" />
            <span>حل المشكلات</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="guide" className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {HELP_GUIDE_SECTIONS.map((sec) => (
              <Badge
                key={sec.id}
                variant={sec.id === activeSection?.id ? "default" : "outline"}
                className="cursor-pointer py-1.5 px-3 text-xs"
                onClick={() => setSelectedSectionId(sec.id)}
              >
                {sec.emoji} {sec.title}
              </Badge>
            ))}
          </div>

          {activeSection && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  {activeSection.emoji} {activeSection.title}
                </CardTitle>
                <CardDescription>{activeSection.summary}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <ol className="list-decimal list-inside space-y-2 text-sm">
                  {activeSection.steps.map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
                {activeSection.tip && (
                  <div className="rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                    💡 نصيحة: {activeSection.tip}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="commands" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">جميع أوامر بوت التلغرام</CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              {BOT_COMMANDS_REFERENCE.map((cmd) => (
                <div
                  key={cmd.command}
                  className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                >
                  <code
                    dir="ltr"
                    className="font-mono text-xs font-bold text-primary"
                  >
                    {cmd.command}
                  </code>
                  <span className="text-sm text-muted-foreground">
                    {cmd.description}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="faq" className="mt-4 space-y-3">
          {HELP_FAQ_ITEMS.map((faq) => (
            <Card key={faq.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm sm:text-base">
                    {faq.question}
                  </CardTitle>
                  <Badge variant="secondary">{faq.category}</Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {faq.answer}
                </p>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="troubleshooting" className="mt-4 space-y-3">
          {HELP_TROUBLESHOOTING_ITEMS.map((item) => (
            <Card key={item.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm sm:text-base">
                  {item.problem}
                </CardTitle>
                <CardDescription>السبب المحتمل: {item.cause}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-foreground leading-relaxed">
                  الحل: {item.solution}
                </p>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
