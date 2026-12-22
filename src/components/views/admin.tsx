"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { ShieldCheck, Check, X, Star, Plus, FileText, Users, BookOpen, Layers, Settings2, Trash2, Pencil, Eye, BadgeCheck, Building2, UserCog, Tags, BellPlus, Send, Search, Megaphone, ChevronUp, ChevronDown, Newspaper, KeyRound, Copy } from "lucide-react";
import { api, post, put, patch, del } from "@/lib/api";
import { withBusy } from "@/lib/busy";
import { imgSrc, SectionTitle, EmptyState, fmtDate } from "@/components/shared";
import { useApp } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { UploadButton } from "@/components/upload-button";
import { useLiveSettings } from "@/components/use-live-settings";
import { adsIntervalSec, adsRadiusPx } from "@/lib/settingsClient";
import { DesignConsole } from "@/components/views/admin-design";
import { CurationConsole } from "@/components/views/admin-curation";

type Queue = {
  publishers: { id: string; companyName: string; contactEmail: string; about?: string | null; logoImageId?: string | null; email: string; createdAt: string }[];
  stats: { publishers: number; magazines: number; editions: number; readers: number; users: number };
};

type Cat = { id: string; name: string; slug: string; sortOrder: number; magazines: number };
type AdminMag = {
  id: string; name: string; logoImageId: string; featured: boolean; editionsCount?: number;
  publisher?: { id?: string; companyName: string } | null;
};
type PageRow = { slug: string; title: string; content: string; updatedAt: string };
type AdminNotif = {
  id: string; title: string; body: string; imageId?: string | null; linkUrl?: string | null; read: boolean; createdAt: string;
  user: { name: string; email: string; role: string };
};
type AdRow = {
  id: string; title: string; imageId: string; linkUrl: string | null;
  active: boolean; sortOrder: number; createdAt: string;
  publisherId: string | null; publisherName: string | null;
  clickCount: number; lastClickAt: string | null;
};

type Overview = {
  publishers: {
    id: string; companyName: string; contactEmail: string; about?: string | null; logoImageId?: string | null;
    status: string; rejectionReason?: string | null; email: string; magazines: number; createdAt: string;
  }[];
  magazines: {
    id: string; name: string; logoImageId: string; featured: boolean; frequency?: string | null;
    publisher: { companyName: string; status: string }; editionsCount: number; readers: number; createdAt: string;
  }[];
  editions: {
    id: string; title: string; issueNumber?: string | null; thumbnailImageId: string; flipbookUrl: string;
    publishedAt: string; magazine: { id: string; name: string }; publisher: { companyName: string; status: string };
  }[];
  readers: { id: string; name: string; email: string; favourites: number; createdAt: string }[];
  accounts: {
    id: string; name: string; email: string; role: string; companyName?: string | null;
    favourites: number; notifications: number; createdAt: string;
  }[];
};

const statusStyle: Record<string, string> = {
  APPROVED: "bg-emerald-100 text-emerald-800",
  PENDING: "bg-amber-100 text-amber-800",
  REJECTED: "bg-red-100 text-red-700",
};
const roleStyle: Record<string, string> = {
  ADMIN: "bg-primary/10 text-primary",
  PUBLISHER: "bg-emerald-100 text-emerald-800",
  READER: "bg-black/5 text-black/60",
};

/** Fields a publisher must fill in before their profile counts as complete.
 *  Profiles stay pending until complete; admins are notified when one is. */
function missingProfileFields(p: { companyName?: string | null; contactEmail?: string | null; about?: string | null; logoImageId?: string | null }): string[] {
  const missing: string[] = [];
  if (!p.companyName || p.companyName.trim().length < 2) missing.push("company name");
  if (!p.contactEmail || !p.contactEmail.trim()) missing.push("contact email");
  if (!p.about || !p.about.trim()) missing.push("about");
  if (!p.logoImageId) missing.push("logo");
  return missing;
}

function Badge({ value, style }: { value: string; style: Record<string, string> }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${style[value] || "bg-black/5 text-black/60"}`}>
      {value}
    </span>
  );
}

/** One row of the admin console's vertical section nav. */
function NavTrigger({ value, icon, children }: { value: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <TabsTrigger
      value={value}
      className="group flex h-auto w-full flex-none items-center justify-start gap-2.5 rounded-xl border border-transparent bg-white/50 px-3 py-2.5 text-sm font-medium text-black/60 hover:bg-white data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-black data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-black/10 [&_svg]:h-4 [&_svg]:w-4"
    >
      <span className="shrink-0 text-black/45 group-data-[state=active]:text-primary">{icon}</span>
      {children}
    </TabsTrigger>
  );
}

export function AdminView() {
  const qc = useQueryClient();
  const { data: session } = useSession();
  const selfId = (session?.user as { id?: string } | undefined)?.id;
  const openReader = useApp((s) => s.openReader);
  const [rejectTarget, setRejectTarget] = useState<{ id: string; title: string } | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; body: string; run: () => void } | null>(null);
  const [resetTarget, setResetTarget] = useState<{ id: string; name: string; email: string } | null>(null);
  // id may be the publisher profile id (Publishers tab) or the account id (Accounts tab)
  const [editPubTarget, setEditPubTarget] = useState<{ id: string; name: string } | null>(null);

  const { data: q, isLoading } = useQuery({ queryKey: ["admin-queue"], queryFn: () => api<Queue>("/api/admin/queue") });
  const { data: cats } = useQuery({ queryKey: ["categories"], queryFn: () => api<Cat[]>("/api/categories") });
  const { data: allMags } = useQuery({ queryKey: ["magazines", "admin-all"], queryFn: () => api<AdminMag[]>("/api/magazines?scope=all") });
  const { data: ov } = useQuery({ queryKey: ["admin-overview"], queryFn: () => api<Overview>("/api/admin/overview") });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["admin-queue"] });
    qc.invalidateQueries({ queryKey: ["admin-overview"] });
    qc.invalidateQueries({ queryKey: ["magazines"] });
  };

  const review = useMutation({
    mutationFn: (b: { type: string; id: string; action: string; reason?: string }) =>
      withBusy("Updating…", () => post("/api/admin/review", b)),
    onSuccess: (_r, b) => {
      toast.success(
        b.action === "approve" ? "Publisher approved — their content is now live." : b.action === "reject" ? "Rejected with reason." : b.action === "feature" ? "Featured on the Magazines catalogue." : "Removed from featured."
      );
      invalidateAll();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const deleteMag = useMutation({
    mutationFn: (id: string) => withBusy("Deleting magazine…", () => del("/api/magazines/" + id)),
    onSuccess: () => { toast.success("Magazine and all its editions deleted."); invalidateAll(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const deleteEd = useMutation({
    mutationFn: (id: string) => withBusy("Deleting edition…", () => del("/api/editions/" + id)),
    onSuccess: () => { toast.success("Edition deleted."); invalidateAll(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const setRole = useMutation({
    mutationFn: (b: { id: string; role: string }) => withBusy("Updating account…", () => patch("/api/admin/users/" + b.id, { role: b.role })),
    onSuccess: () => { toast.success("Account role updated."); invalidateAll(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const deleteAccount = useMutation({
    mutationFn: (id: string) => withBusy("Deleting account…", () => del("/api/admin/users/" + id)),
    onSuccess: () => { toast.success("Account deleted with all its content."); invalidateAll(); },
    onError: (e) => toast.error((e as Error).message),
  });
  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-muted" />;

  const stats = q?.stats;

  return (
    <div className="space-y-6">
      <SectionTitle sub="Approve publishers, curate the catalogue and tune the platform">Admin console</SectionTitle>

      {/* stats */}
      {stats && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            { label: "Publishers", value: stats.publishers, icon: Users },
            { label: "Magazines", value: stats.magazines, icon: BookOpen },
            { label: "Editions", value: stats.editions, icon: Layers },
            { label: "Registered readers", value: stats.readers, icon: Users },
            { label: "All accounts", value: stats.users, icon: ShieldCheck },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl bg-white/85 p-4 ring-1 ring-black/5">
              <s.icon className="h-4 w-4 text-primary" />
              <p className="mt-1 text-2xl font-extrabold text-black">{s.value}</p>
              <p className="text-xs text-black/55">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      <Tabs defaultValue="approvals" className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
        {/* vertical stacked section nav with icons */}
        <TabsList className="h-auto w-full shrink-0 flex-col items-stretch gap-1 bg-transparent p-0 lg:sticky lg:top-20 lg:w-56">
          <NavTrigger value="approvals" icon={<BadgeCheck />}>
            <span className="truncate">Approvals</span>
            {q && q.publishers.length > 0 && (
              <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{q.publishers.length}</span>
            )}
          </NavTrigger>
          <NavTrigger value="publishers" icon={<Building2 />}><span className="truncate">All publishers</span></NavTrigger>
          <NavTrigger value="magazines" icon={<BookOpen />}><span className="truncate">Magazines</span></NavTrigger>
          <NavTrigger value="editions" icon={<Layers />}><span className="truncate">Editions</span></NavTrigger>
          <NavTrigger value="readers" icon={<Users />}><span className="truncate">Readers</span></NavTrigger>
          <NavTrigger value="accounts" icon={<UserCog />}><span className="truncate">Accounts</span></NavTrigger>
          <NavTrigger value="categories" icon={<Tags />}><span className="truncate">Categories</span></NavTrigger>
          <NavTrigger value="content" icon={<Newspaper />}><span className="truncate">Content curation</span></NavTrigger>
          <NavTrigger value="ads" icon={<Megaphone />}><span className="truncate">Ads</span></NavTrigger>
          <NavTrigger value="notifications" icon={<BellPlus />}><span className="truncate">Notifications</span></NavTrigger>
          <NavTrigger value="design" icon={<Settings2 />}><span className="truncate">Design</span></NavTrigger>
          <NavTrigger value="pages" icon={<FileText />}><span className="truncate">Legal pages</span></NavTrigger>
        </TabsList>

        <div className="min-w-0 flex-1">
        {/* ------- approvals: pending publishers ------- */}
        <TabsContent value="approvals" className="space-y-4">
          <p className="text-sm text-black/55">
            Publisher profiles stay pending until all details are filled in — you are notified the moment one is complete and ready to approve.
          </p>
          <section>
            <h3 className="mb-2 font-bold text-black">Publisher registrations</h3>
            {!q || q.publishers.length === 0 ? (
              <p className="text-sm text-black/50">Nothing pending.</p>
            ) : (
              q.publishers.map((p) => (
                <div key={p.id} className="mb-2 flex items-center gap-3 rounded-2xl bg-white/85 p-4 ring-1 ring-black/5">
                  <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary/10">
                    {p.logoImageId ? <img src={imgSrc(p.logoImageId)} alt="" className="h-full w-full object-contain" /> : <Users className="h-5 w-5 text-primary" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-black">{p.companyName}</p>
                    <p className="truncate text-xs text-black/55">{p.email} · {p.contactEmail}{p.about ? ` · ${p.about}` : ""}</p>
                    {missingProfileFields(p).length > 0 && (
                      <p className="mt-0.5 text-xs font-semibold text-amber-700">Incomplete — still missing: {missingProfileFields(p).join(", ")}</p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    className="gap-1 bg-emerald-700 hover:bg-emerald-800"
                    onClick={() => {
                      const missing = missingProfileFields(p);
                      if (missing.length === 0) {
                        review.mutate({ type: "publisher", id: p.id, action: "approve" });
                      } else {
                        setConfirm({
                          title: `Approve “${p.companyName}” with an incomplete profile?`,
                          body: `Still missing: ${missing.join(", ")}. You can approve anyway, but their public profile will look unfinished.`,
                          run: () => review.mutate({ type: "publisher", id: p.id, action: "approve" }),
                        });
                      }
                    }}
                  >
                    <Check className="h-4 w-4" /> Approve
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1 text-red-700" onClick={() => setRejectTarget({ id: p.id, title: p.companyName })}>
                    <X className="h-4 w-4" /> Reject
                  </Button>
                </div>
              ))
            )}
          </section>
        </TabsContent>

        {/* ------- all publishers: full directory with approve / revoke ------- */}
        <TabsContent value="publishers" className="space-y-3">
          <p className="text-sm text-black/55">
            Every publisher on the platform. Revoking an approved publisher immediately hides all of their content.
          </p>
          {!ov || ov.publishers.length === 0 ? (
            <EmptyState icon={<Users className="h-6 w-6" />} title="No publishers yet" hint="Publishers register through the Sign in screen." />
          ) : (
            <ul className="space-y-2">
              {ov.publishers.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/85 p-3 ring-1 ring-black/5">
                  <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary/10">
                    {p.logoImageId ? <img src={imgSrc(p.logoImageId)} alt="" className="h-full w-full object-contain" /> : <Users className="h-5 w-5 text-primary" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold text-black">{p.companyName}</p>
                      <Badge value={p.status} style={statusStyle} />
                      {p.status !== "APPROVED" && (
                        <Badge
                          value={missingProfileFields(p).length > 0 ? "INCOMPLETE" : "COMPLETE"}
                          style={{ COMPLETE: "bg-emerald-100 text-emerald-800", INCOMPLETE: "bg-amber-100 text-amber-800" }}
                        />
                      )}
                    </div>
                    <p className="truncate text-xs text-black/50">
                      {p.email} · {p.contactEmail} · {p.magazines} magazine{p.magazines === 1 ? "" : "s"} · registered {fmtDate(p.createdAt)}
                      {p.status === "REJECTED" && p.rejectionReason ? ` · reason: ${p.rejectionReason}` : ""}
                      {p.status !== "APPROVED" && missingProfileFields(p).length > 0 ? ` · missing: ${missingProfileFields(p).join(", ")}` : ""}
                    </p>
                  </div>
                  {p.status !== "APPROVED" && (
                    <Button
                      size="sm"
                      className="gap-1 bg-emerald-700 hover:bg-emerald-800"
                      onClick={() => {
                        const missing = missingProfileFields(p);
                        if (missing.length === 0) {
                          review.mutate({ type: "publisher", id: p.id, action: "approve" });
                        } else {
                          setConfirm({
                            title: `Approve “${p.companyName}” with an incomplete profile?`,
                            body: `Still missing: ${missing.join(", ")}. You can approve anyway, but their public profile will look unfinished.`,
                            run: () => review.mutate({ type: "publisher", id: p.id, action: "approve" }),
                          });
                        }
                      }}
                    >
                      <Check className="h-4 w-4" /> Approve
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    aria-label={`Edit publisher profile of ${p.companyName}`}
                    onClick={() => setEditPubTarget({ id: p.id, name: p.companyName })}
                  >
                    <Pencil className="h-4 w-4" /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 text-red-700"
                    onClick={() => setRejectTarget({ id: p.id, title: p.companyName })}
                  >
                    <X className="h-4 w-4" /> {p.status === "APPROVED" ? "Revoke" : "Reject"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {/* ------- magazines: feature management (all publishers) ------- */}
        <TabsContent value="magazines">
          {!allMags || allMags.length === 0 ? (
            <EmptyState icon={<Star className="h-6 w-6" />} title="No magazines yet" hint="Magazines appear here as soon as approved publishers create them." />
          ) : (
            <ul className="space-y-2">
              {allMags.map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-white/85 p-3 ring-1 ring-black/5">
                  <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted/60 ring-1 ring-black/10">
                    <img src={imgSrc(m.logoImageId, "/icons/icon-192.png")} alt="" className="h-full w-full object-contain" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-black">{m.name}</p>
                    <p className="truncate text-xs text-black/50">
                      {m.publisher?.companyName || "Unknown publisher"}
                      {m.editionsCount !== undefined ? ` · ${m.editionsCount} edition${m.editionsCount === 1 ? "" : "s"}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={m.featured ? "default" : "outline"}
                    className="gap-1.5"
                    onClick={() => review.mutate({ type: "magazine", id: m.id, action: m.featured ? "unfeature" : "feature" })}
                  >
                    <Star className={`h-4 w-4 ${m.featured ? "fill-current" : ""}`} /> {m.featured ? "Featured" : "Feature"}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-black/40 hover:text-red-600"
                    aria-label={`Delete ${m.name}`}
                    onClick={() =>
                      setConfirm({
                        title: `Delete “${m.name}”?`,
                        body: "This permanently removes the magazine and every edition in it. Readers lose access immediately.",
                        run: () => deleteMag.mutate(m.id),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {/* ------- all live editions ------- */}
        <TabsContent value="editions" className="space-y-3">
          <p className="text-sm text-black/55">Every edition across the platform. “Hidden” means the publisher is not currently approved.</p>
          {!ov || ov.editions.length === 0 ? (
            <EmptyState icon={<Layers className="h-6 w-6" />} title="No editions yet" hint="Editions appear here the moment a publisher publishes one." />
          ) : (
            <ul className="space-y-2">
              {ov.editions.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/85 p-3 ring-1 ring-black/5">
                  <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted/60 ring-1 ring-black/10">
                    <img src={imgSrc(e.thumbnailImageId, "/icons/icon-192.png")} alt="" className="h-full w-full object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold text-black">{e.title}</p>
                      <Badge value={e.publisher.status === "APPROVED" ? "LIVE" : "HIDDEN"} style={{ LIVE: "bg-emerald-100 text-emerald-800", HIDDEN: "bg-amber-100 text-amber-800" }} />
                    </div>
                    <p className="truncate text-xs text-black/50">
                      {e.magazine.name} · {e.publisher.companyName}
                      {e.issueNumber ? ` · issue ${e.issueNumber}` : ""} · published {fmtDate(e.publishedAt)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => openReader({ url: e.flipbookUrl, title: e.title, magazine: e.magazine.name })}
                  >
                    <Eye className="h-4 w-4" /> Open
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-black/40 hover:text-red-600"
                    aria-label={`Delete ${e.title}`}
                    onClick={() =>
                      setConfirm({
                        title: `Delete edition “${e.title}”?`,
                        body: "This permanently removes the edition from the magazine and from every reader's feed.",
                        run: () => deleteEd.mutate(e.id),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {/* ------- registered readers ------- */}
        <TabsContent value="readers">
          {!ov || ov.readers.length === 0 ? (
            <EmptyState icon={<Users className="h-6 w-6" />} title="No registered readers yet" hint="Readers appear here as soon as they create accounts." />
          ) : (
            <ul className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white/85 ring-1 ring-black/5">
              {ov.readers.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 font-bold text-primary">
                    {(r.name || "R").slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-black">{r.name}</p>
                    <p className="truncate text-xs text-black/50">{r.email}</p>
                  </div>
                  <span className="shrink-0 text-xs text-black/45">{r.favourites} saved</span>
                  <span className="hidden shrink-0 text-xs text-black/45 sm:block">joined {fmtDate(r.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {/* ------- all accounts ------- */}
        <TabsContent value="accounts" className="space-y-3">
          <p className="text-sm text-black/55">
            Every account on the platform. Changing a role takes effect on the person's next sign-in. Deleting an account removes their publisher profile, magazines, editions and favourites.
          </p>
          {!ov || ov.accounts.length === 0 ? (
            <EmptyState icon={<ShieldCheck className="h-6 w-6" />} title="No accounts yet" />
          ) : (
            <ul className="space-y-2">
              {ov.accounts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/85 p-3 ring-1 ring-black/5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground font-bold uppercase">
                    {(a.name || "U").slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold text-black">{a.name}</p>
                      <Badge value={a.role} style={roleStyle} />
                    </div>
                    <p className="truncate text-xs text-black/50">
                      {a.email}
                      {a.companyName ? ` · ${a.companyName}` : ""} · {a.favourites} saved · joined {fmtDate(a.createdAt)}
                    </p>
                  </div>
                  <Select
                    value={a.role}
                    onValueChange={(v) => setRole.mutate({ id: a.id, role: v })}
                    disabled={a.id === selfId}
                  >
                    <SelectTrigger className="h-8 w-[120px] bg-white" aria-label={`Role for ${a.name}`}>
                      <SelectValue placeholder="Role" />
                    </SelectTrigger>
                    <SelectContent>
                      {["READER", "PUBLISHER", "ADMIN"].map((r) => (
                        <SelectItem key={r} value={r}>{r}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {a.role === "PUBLISHER" && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-black/40 hover:text-black"
                      aria-label={`Edit publisher profile of ${a.name}`}
                      onClick={() => setEditPubTarget({ id: a.id, name: a.companyName || a.name })}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-black/40 hover:text-black"
                    aria-label={`Reset password for ${a.name}`}
                    onClick={() => setResetTarget({ id: a.id, name: a.name, email: a.email })}
                  >
                    <KeyRound className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-black/40 hover:text-red-600"
                    aria-label={`Delete account ${a.name}`}
                    disabled={a.id === selfId}
                    onClick={() =>
                      setConfirm({
                        title: `Delete ${a.name}'s account?`,
                        body: a.role === "PUBLISHER"
                          ? "This permanently removes the account and everything published under it: the publisher profile, all magazines and all editions."
                          : "This permanently removes the account, their saved magazines and their notifications.",
                        run: () => deleteAccount.mutate(a.id),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {/* ------- categories ------- */}
        <TabsContent value="categories">
          <CategoriesAdmin cats={cats || []} />
        </TabsContent>

        {/* ------- content curation: Discover feed + magazines catalogue ------- */}
        <TabsContent value="content" className="space-y-4">
          <p className="text-sm text-black/55">
            Shape what readers see: the Discover feed and the public Magazines catalogue. Changes save instantly and apply to everyone on their next visit.
          </p>
          <CurationConsole />
        </TabsContent>

        {/* ------- ads: publish and manage sponsored banners ------- */}
        <TabsContent value="ads">
          <AdsAdmin publishers={ov?.publishers ?? []} />
        </TabsContent>

        {/* ------- notifications: compose + send to users ------- */}
        <TabsContent value="notifications">
          <NotificationsAdmin accounts={ov?.accounts ?? []} />
        </TabsContent>

        {/* ------- design console ------- */}
        <TabsContent value="design">
          <DesignConsole />
        </TabsContent>

        {/* ------- legal pages ------- */}
        <TabsContent value="pages">
          <PagesAdmin />
        </TabsContent>
        </div>
      </Tabs>

      <RejectDialog target={rejectTarget} onClose={() => setRejectTarget(null)} onConfirm={(reason) => review.mutate({ type: "publisher", id: rejectTarget!.id, action: "reject", reason })} />
      <ConfirmDialog target={confirm} onClose={() => setConfirm(null)} />
      <ResetPasswordDialog target={resetTarget} onClose={() => setResetTarget(null)} />
      <PublisherProfileEditor target={editPubTarget} onClose={() => setEditPubTarget(null)} onChanged={invalidateAll} />
    </div>
  );
}

function ConfirmDialog({
  target, onClose,
}: {
  target: { title: string; body: string; run: () => void } | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!target} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{target?.title}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-black/65">{target?.body}</p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={() => { target?.run(); onClose(); }}>
            Yes, delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Client-side stand-in password: 12 unambiguous characters, crypto-random. */
function strongPassword(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(12);
  window.crypto.getRandomValues(bytes);
  const core = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `${core}5xK`;
}

/** Admin action: set a new password for any account without touching the
 *  database. Type one, or press "Generate" and share it with the person. */
function ResetPasswordDialog({
  target, onClose,
}: { target: { id: string; name: string; email: string } | null; onClose: () => void }) {
  const [val, setVal] = useState("");
  const [copied, setCopied] = useState(false);
  const resetMut = useMutation({
    mutationFn: () =>
      withBusy("Resetting password…", () =>
        post(`/api/admin/users/${target!.id}/password`, { password: val })
      ),
    onSuccess: () => {
      toast.success(`Password updated — share it with ${target!.name} (${target!.email}).`);
      setVal("");
      onClose();
    },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <Dialog
      open={!!target}
      onOpenChange={(v) => {
        if (!v) {
          setVal("");
          setCopied(false);
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset password — {target?.name}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-black/65">
          Set a new password for <span className="font-semibold">{target?.email}</span>. The person is notified in-app; their old password stops working immediately.
        </p>
        <div className="space-y-1.5">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Label htmlFor="reset-pass">New password</Label>
              <PasswordInput
                id="reset-pass"
                value={val}
                onChange={(e) => { setVal(e.target.value); setCopied(false); }}
                placeholder="6+ characters"
                className="bg-white"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => { setVal(strongPassword()); setCopied(false); }}
            >
              Generate
            </Button>
          </div>
          {val && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(val);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                } catch {
                  toast.error("Could not copy — select the text and copy manually.");
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <Copy className="h-3.5 w-3.5" /> {copied ? "Copied!" : "Copy password"}
            </button>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => resetMut.mutate()} disabled={resetMut.isPending || val.length < 6}>
            Update password
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({
  target, onClose, onConfirm,
}: { target: { id: string; title: string } | null; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Dialog open={!!target} onOpenChange={(v) => { if (!v) { setReason(""); onClose(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject “{target?.title}”</DialogTitle>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label>Reason sent to the publisher</Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. We could not verify your publication details." className="bg-white" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            variant="destructive"
            disabled={reason.trim().length < 3}
            onClick={() => { onConfirm(reason.trim()); setReason(""); onClose(); }}
          >
            Reject
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- admin editor: fix a publisher's profile, logos and thumbnails ---------------- */

type AdminPubDetail = {
  user: { id: string; name: string; email: string; role: string } | null;
  publisher: {
    id: string; userId: string; companyName: string; contactEmail: string;
    about: string | null; logoImageId: string | null; status: string; rejectionReason: string | null;
  };
  magazines: {
    id: string; name: string; logoImageId: string; frequency: string | null; featured: boolean;
    category: { id: string; name: string } | null;
    editions: { id: string; title: string; issueNumber: string | null; thumbnailImageId: string; flipbookUrl: string; publishedAt: string }[];
  }[];
};

/** Opens the publisher editor: fetches the profile, magazines and editions and
 *  lets the admin replace a wrong logo or edition image in one place. */
function PublisherProfileEditor({
  target, onClose, onChanged,
}: { target: { id: string; name: string } | null; onClose: () => void; onChanged: () => void }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-publisher", target?.id],
    queryFn: () => api<AdminPubDetail>(`/api/admin/publishers/${target!.id}`),
    enabled: !!target,
  });
  if (!target) return null;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit publisher — {target.name}</DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <div className="h-40 animate-pulse rounded-xl bg-muted" />
        ) : error || !data ? (
          <p className="rounded-xl bg-muted/60 px-4 py-6 text-center text-sm text-black/55">
            This account has no publisher profile yet — promote it from Admin → Accounts first.
          </p>
        ) : (
          <PublisherProfileForm detail={data} onClose={onClose} onChanged={onChanged} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PublisherProfileForm({
  detail, onClose, onChanged,
}: { detail: AdminPubDetail; onClose: () => void; onChanged: () => void }) {
  const qc = useQueryClient();
  const p = detail.publisher;
  const [companyName, setCompanyName] = useState(p.companyName);
  const [contactEmail, setContactEmail] = useState(p.contactEmail);
  const [about, setAbout] = useState(p.about || "");
  const [logoId, setLogoId] = useState(p.logoImageId || "");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-publisher", p.userId] });
    qc.invalidateQueries({ queryKey: ["admin-publisher", p.id] });
    onChanged();
  };

  const save = useMutation({
    mutationFn: () =>
      withBusy("Saving profile…", () =>
        patch(`/api/admin/publishers/${p.id}`, { companyName, contactEmail, about, logoImageId: logoId || null })
      ),
    onSuccess: () => { toast.success("Publisher profile updated."); refresh(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const setMagLogo = useMutation({
    mutationFn: (b: { magId: string; imageId: string }) =>
      withBusy("Replacing logo…", () => patch(`/api/magazines/${b.magId}`, { logoImageId: b.imageId })),
    onSuccess: () => { toast.success("Magazine logo replaced."); refresh(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const setThumb = useMutation({
    mutationFn: (b: { edId: string; imageId: string }) =>
      withBusy("Replacing image…", () => patch(`/api/editions/${b.edId}`, { thumbnailImageId: b.imageId })),
    onSuccess: () => { toast.success("Edition image replaced."); refresh(); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="space-y-4">
      {/* --- company profile --- */}
      <div className="space-y-3 rounded-xl bg-muted/40 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-black/45">Company profile</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Company / publication name</Label>
            <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="bg-white" />
          </div>
          <div className="space-y-1.5">
            <Label>Contact email</Label>
            <Input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="bg-white" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>About</Label>
          <Textarea value={about} onChange={(e) => setAbout(e.target.value)} className="bg-white min-h-[64px]" />
        </div>
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted/60 ring-1 ring-black/10">
            {logoId ? <img src={imgSrc(logoId)} alt="publisher logo" className="h-full w-full object-contain" /> : <Building2 className="h-5 w-5 text-black/35" />}
          </div>
          <UploadButton
            kind="company-logo"
            square
            maxBytes={1024 * 1024}
            label={logoId ? "Replace logo" : "Upload logo"}
            onUploaded={(r) => { setLogoId(r.id); toast.success("Logo uploaded — press Save to apply it."); }}
          />
          <span className="text-[11px] leading-tight text-black/45">Square, PNG / JPG / WebP, max 1 MB.</span>
        </div>
        <div className="flex justify-end">
          <Button onClick={() => save.mutate()} disabled={save.isPending || companyName.trim().length < 2}>Save profile</Button>
        </div>
      </div>

      {/* --- magazines: brand logos --- */}
      <p className="text-xs font-semibold uppercase tracking-wide text-black/45">Magazines &amp; editions</p>
      <p className="text-xs text-black/55">
        Replace a wrong magazine logo or edition cover image. Changes go live immediately.
      </p>
      {detail.magazines.length === 0 && (
        <p className="rounded-xl bg-muted/60 px-4 py-5 text-center text-sm text-black/50">This publisher has no magazines yet.</p>
      )}
      <ul className="space-y-3">
        {detail.magazines.map((m) => (
          <li key={m.id} className="space-y-2.5 rounded-xl bg-white/85 p-3 ring-1 ring-black/10">
            <div className="flex flex-wrap items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted/60 ring-1 ring-black/10">
                <img src={imgSrc(m.logoImageId, "/icons/icon-192.png")} alt="" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-black">{m.name}</p>
                <p className="truncate text-xs text-black/50">
                  {m.category?.name || "No category"}{m.frequency ? ` · ${m.frequency}` : ""}
                  {` · ${m.editions.length} edition${m.editions.length === 1 ? "" : "s"}`}
                </p>
              </div>
              <UploadButton
                kind="magazine-logo"
                square
                maxBytes={1024 * 1024}
                label="Replace logo"
                onUploaded={(r) => setMagLogo.mutate({ magId: m.id, imageId: r.id })}
              />
            </div>
            {m.editions.length > 0 && (
              <ul className="divide-y divide-black/5 rounded-lg border border-black/5">
                {m.editions.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 px-2.5 py-2">
                    <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted/60 ring-1 ring-black/10">
                      <img src={imgSrc(e.thumbnailImageId, "/icons/icon-192.png")} alt="" className="h-full w-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-black">{e.title}</p>
                      <p className="truncate text-xs text-black/45">{e.issueNumber ? `issue ${e.issueNumber} · ` : ""}{fmtDate(e.publishedAt)}</p>
                    </div>
                    <UploadButton
                      kind="edition"
                      maxBytes={1024 * 1024}
                      label="Replace image"
                      onUploaded={(r) => setThumb.mutate({ edId: e.id, imageId: r.id })}
                    />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <div className="flex justify-end">
        <Button variant="outline" onClick={onClose}>Close</Button>
      </div>
    </div>
  );
}

/** Publish and manage the sponsored banners that rotate above Discover. */
function AdsAdmin({ publishers }: { publishers: Overview["publishers"] }) {
  const qc = useQueryClient();
  const settings = useLiveSettings();
  // Polled so the per-banner click counters tick live while this tab is open.
  const { data: ads } = useQuery({ queryKey: ["admin-ads"], queryFn: () => api<AdRow[]>("/api/admin/ads"), refetchInterval: 15_000 });

  const [title, setTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [pubId, setPubId] = useState("none"); // "none" = no client (house banner)
  const [pendingImage, setPendingImage] = useState<{ id: string; url: string } | null>(null);
  // null = the admin has not touched the slider yet — show the live server value
  const [radius, setRadius] = useState<number | null>(null);
  const [intervalSec, setIntervalSec] = useState<number | null>(null);
  const [editing, setEditing] = useState<AdRow | null>(null);
  const [confirmDel, setConfirmDel] = useState<AdRow | null>(null);

  const radiusVal = radius ?? adsRadiusPx(settings?.ads_radius);
  const intervalVal = intervalSec ?? adsIntervalSec(settings?.ads_interval);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin-ads"] });
    qc.invalidateQueries({ queryKey: ["ads"] });
  };

  const create = useMutation({
    mutationFn: () =>
      withBusy("Publishing banner…", () =>
        post("/api/admin/ads", {
          title: title.trim(),
          imageId: pendingImage!.id,
          linkUrl: linkUrl.trim(),
          publisherId: pubId === "none" ? null : pubId,
        })
      ),
    onSuccess: () => {
      toast.success("Banner published — it now rotates above Discover.");
      setTitle("");
      setLinkUrl("");
      setPubId("none");
      setPendingImage(null);
      invalidate();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const update = useMutation({
    mutationFn: (b: { id: string; data: Record<string, unknown> }) =>
      withBusy("Saving…", () => patch("/api/admin/ads/" + b.id, b.data)),
    onSuccess: () => invalidate(),
    onError: (e) => toast.error((e as Error).message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => withBusy("Deleting banner…", () => del("/api/admin/ads/" + id)),
    onSuccess: () => {
      toast.success("Banner deleted.");
      setConfirmDel(null);
      invalidate();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const saveDisplay = useMutation({
    mutationFn: () =>
      withBusy("Saving…", () => put("/api/settings", { ads_radius: String(radiusVal), ads_interval: String(intervalVal) })),
    onSuccess: () => {
      toast.success("Display settings saved — the carousel updates immediately.");
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  // Reorder by swapping sortOrder with the neighbour above/below.
  const move = (b: AdRow, dir: -1 | 1) => {
    const list = ads ?? [];
    const i = list.findIndex((x) => x.id === b.id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    update.mutate({ id: b.id, data: { sortOrder: list[j].sortOrder } });
    update.mutate({ id: list[j].id, data: { sortOrder: b.sortOrder } });
  };

  const canPublish = title.trim().length > 0 && !!pendingImage;

  return (
    <div className="space-y-4">
      {/* publish a new banner */}
      <div className="space-y-3 rounded-2xl bg-white/85 p-4 ring-1 ring-black/5">
        <p className="font-bold text-black">New banner</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="grid h-[110px] w-full shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-black/20 bg-muted/40 sm:w-[190px]">
            {pendingImage ? (
              <img src={pendingImage.url} alt="Banner preview" className="h-full w-full object-cover" />
            ) : (
              <UploadButton kind="ad-banner" label="Upload image" onUploaded={setPendingImage} />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="Banner title (internal, also the image alt text)"
              className="bg-white"
              aria-label="Banner title"
            />
            <Input
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="Click-through link — optional, e.g. https://example.com/promo"
              className="bg-white"
              aria-label="Banner link URL"
            />
            <div className="space-y-1">
              <Label className="text-xs text-black/60">Client (publisher) — optional, for click reporting</Label>
              <Select value={pubId} onValueChange={setPubId}>
                <SelectTrigger className="bg-white" aria-label="Client publisher for this banner">
                  <SelectValue placeholder="Assign a client" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No client (house banner)</SelectItem>
                  {publishers.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.companyName}
                      {p.status !== "APPROVED" ? ` (${p.status.toLowerCase()})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pendingImage && (
                <Button size="sm" variant="ghost" onClick={() => setPendingImage(null)}>
                  Replace image
                </Button>
              )}
              <Button size="sm" className="gap-1.5" disabled={!canPublish || create.isPending} onClick={() => create.mutate()}>
                <Megaphone className="h-4 w-4" /> Publish banner
              </Button>
              <span className="text-xs text-black/45">PNG, JPG or WebP · up to 2 MB</span>
            </div>
          </div>
        </div>
      </div>

      {/* carousel display settings */}
      <div className="space-y-3 rounded-2xl bg-white/85 p-4 ring-1 ring-black/5">
        <p className="font-bold text-black">Carousel display</p>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs text-black/60">Rounded corners — {radiusVal} px</Label>
            <Slider
              value={[radiusVal]}
              min={0}
              max={64}
              step={1}
              onValueChange={(v) => setRadius(v[0])}
              aria-label="Banner corner radius in pixels"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-black/60">Seconds per slide — {intervalVal} s</Label>
            <Slider
              value={[intervalVal]}
              min={2}
              max={60}
              step={1}
              onValueChange={(v) => setIntervalSec(v[0])}
              aria-label="Seconds each banner stays on screen"
            />
          </div>
        </div>
        <Button size="sm" disabled={saveDisplay.isPending} onClick={() => saveDisplay.mutate()}>
          Save display settings
        </Button>
        <p className="text-xs text-black/45">
          Banners rotate in an infinite loop with a slide transition — they pause while a visitor hovers, focuses or swipes.
        </p>
      </div>

      {/* manage existing banners */}
      <div className="space-y-2">
        <p className="font-bold text-black">Published banners {ads && ads.length > 0 ? `(${ads.length})` : ""}</p>
        {!ads || ads.length === 0 ? (
          <p className="text-sm text-black/50">No banners yet — publish one above and it appears above Discover immediately.</p>
        ) : (
          <ul className="space-y-2">
            {ads.map((b, i) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/85 p-3 ring-1 ring-black/5">
                <div className="grid h-12 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted/60 ring-1 ring-black/10">
                  <img src={imgSrc(b.imageId)} alt="" className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-black">{b.title}</p>
                  <p className="truncate text-xs text-black/50">
                    {b.linkUrl ? b.linkUrl.replace(/^https?:\/\//, "") : "No link"} · #{i + 1} in rotation
                  </p>
                  <p className="truncate text-xs text-black/50">
                    {b.publisherName ? (
                      <>Client: <span className="font-semibold text-black/70">{b.publisherName}</span></>
                    ) : (
                      "No client assigned"
                    )}{" "}
                    · <span className="font-semibold text-black/70">{b.clickCount}</span> click{b.clickCount === 1 ? "" : "s"}
                    {b.lastClickAt ? ` · last ${fmtDate(b.lastClickAt)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Move ${b.title} earlier`} disabled={i === 0} onClick={() => move(b, -1)}>
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Move ${b.title} later`} disabled={i === (ads?.length ?? 1) - 1} onClick={() => move(b, 1)}>
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Edit ${b.title}`} onClick={() => setEditing(b)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-black/40 hover:text-red-600" aria-label={`Delete ${b.title}`} onClick={() => setConfirmDel(b)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-black/45">{b.active ? "Live" : "Hidden"}</span>
                  <Switch
                    checked={b.active}
                    onCheckedChange={(v) => {
                      update.mutate({ id: b.id, data: { active: v } });
                      toast.success(v ? "Banner is live." : "Banner hidden from readers.");
                    }}
                    aria-label={`Toggle ${b.title}`}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <EditAdDialog banner={editing} publishers={publishers} onClose={() => setEditing(null)} />
      <ConfirmDialog
        target={confirmDel ? { title: `Delete “${confirmDel.title}”?`, body: "The banner is removed from the carousel immediately. Its image is deleted too.", run: () => remove.mutate(confirmDel.id) } : null}
        onClose={() => setConfirmDel(null)}
      />
    </div>
  );
}

function EditAdDialog({ banner, publishers, onClose }: { banner: AdRow | null; publishers: Overview["publishers"]; onClose: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [imageId, setImageId] = useState<string | null>(null);
  const [publisherId, setPublisherId] = useState<string | null>(null);
  const reset = () => {
    setTitle(null);
    setLinkUrl(null);
    setImageId(null);
    setPublisherId(null);
  };
  const t = title ?? banner?.title ?? "";
  const l = linkUrl ?? banner?.linkUrl ?? "";
  const img = imageId ?? banner?.imageId ?? "";
  const pub = publisherId ?? banner?.publisherId ?? null;

  const save = useMutation({
    mutationFn: () =>
      withBusy("Saving…", () => {
        const data: Record<string, unknown> = { title: t.trim(), linkUrl: l.trim(), publisherId: pub };
        if (imageId) data.imageId = imageId;
        return patch("/api/admin/ads/" + banner!.id, data);
      }),
    onSuccess: () => {
      toast.success("Banner updated.");
      qc.invalidateQueries({ queryKey: ["admin-ads"] });
      qc.invalidateQueries({ queryKey: ["ads"] });
      reset();
      onClose();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <Dialog open={!!banner} onOpenChange={(v) => { if (!v) { reset(); onClose(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit banner</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <div className="space-y-1">
            <Label className="text-xs text-black/60">Title</Label>
            <Input value={t} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="bg-white" aria-label="Banner title" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-black/60">Link URL (optional)</Label>
            <Input value={l} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://…" className="bg-white" aria-label="Banner link URL" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-black/60">Client (publisher) — for click reporting</Label>
            <Select value={pub ?? "none"} onValueChange={(v) => setPublisherId(v === "none" ? null : v)}>
              <SelectTrigger className="bg-white" aria-label="Client publisher">
                <SelectValue placeholder="Assign a client" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No client (house banner)</SelectItem>
                {publishers.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.companyName}
                    {p.status !== "APPROVED" ? ` (${p.status.toLowerCase()})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-3">
            <div className="grid h-14 w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted/60 ring-1 ring-black/10">
              {img && <img src={imgSrc(img)} alt="" className="h-full w-full object-cover" />}
            </div>
            <UploadButton kind="ad-banner" label="Replace image" onUploaded={(r) => setImageId(r.id)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { reset(); onClose(); }}>Cancel</Button>
          <Button disabled={save.isPending || t.trim().length === 0} onClick={() => save.mutate()}>Save changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CategoriesAdmin({ cats }: { cats: Cat[] }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  const add = useMutation({
    mutationFn: () => withBusy("Saving…", () => post("/api/categories", { name })),
    onSuccess: () => { toast.success("Category added."); setName(""); qc.invalidateQueries({ queryKey: ["categories"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const rename = useMutation({
    mutationFn: (b: { id: string; name: string }) => withBusy("Saving…", () => patch("/api/categories/" + b.id, { name: b.name })),
    onSuccess: () => { toast.success("Category renamed."); setEditing(null); qc.invalidateQueries({ queryKey: ["categories"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => withBusy("Deleting…", () => del("/api/categories/" + id)),
    onSuccess: () => { toast.success("Category deleted."); qc.invalidateQueries({ queryKey: ["categories"] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" className="bg-white" aria-label="New category name" />
        <Button className="gap-1.5" onClick={() => name.trim() && add.mutate()} disabled={add.isPending}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>
      <ul className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white/85 ring-1 ring-black/5">
        {cats.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-4 py-2.5">
            {editing?.id === c.id ? (
              <>
                <Input value={editing.name} onChange={(e) => setEditing({ id: c.id, name: e.target.value })} className="h-8 bg-white" aria-label="Category name" />
                <Button size="sm" onClick={() => rename.mutate({ id: c.id, name: editing.name })}>Save</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              </>
            ) : (
              <>
                <span className="flex-1 font-medium text-black">{c.name}</span>
                <span className="text-xs text-black/45">{c.magazines} magazine{c.magazines === 1 ? "" : "s"}</span>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing({ id: c.id, name: c.name })} aria-label={`Rename ${c.name}`}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 text-black/40 hover:text-red-600" onClick={() => remove.mutate(c.id)} aria-label={`Delete ${c.name}`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </li>
        ))}
        {cats.length === 0 && <li className="px-4 py-6 text-sm text-black/50">No categories yet.</li>}
      </ul>
    </div>
  );
}

const NOTIF_TARGETS = [
  { value: "all", label: "All users" },
  { value: "role:READER", label: "All readers" },
  { value: "role:PUBLISHER", label: "All publishers" },
  { value: "role:ADMIN", label: "All admins" },
  { value: "users", label: "Selected users…" },
] as const;

/** Compose and send a notification to every user, a role, or a hand-picked
 *  list, and see what was sent recently. */
function NotificationsAdmin({ accounts }: { accounts: Overview["accounts"] }) {
  const qc = useQueryClient();
  const [target, setTarget] = useState<string>("all");
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageId, setImageId] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState("");

  const mode = target === "users" ? "users" : target.startsWith("role:") ? "role" : "all";
  const role = target.startsWith("role:") ? target.slice(5) : undefined;

  const { data: recent } = useQuery({
    queryKey: ["admin-notifications"],
    queryFn: () => api<AdminNotif[]>("/api/admin/notifications"),
  });

  const send = useMutation({
    mutationFn: () =>
      withBusy("Sending…", () =>
        post<{ sent: number }>("/api/admin/notifications", {
          title: title.trim(),
          body: body.trim(),
          mode,
          role,
          userIds: [...picked],
          imageId: imageId || undefined,
          linkUrl: linkUrl.trim() || undefined,
        })
      ),
    onSuccess: (r) => {
      toast.success(`Notification sent to ${r.sent} user${r.sent === 1 ? "" : "s"}.`);
      setTitle("");
      setBody("");
      setImageId(null);
      setLinkUrl("");
      setPicked(new Set());
      setFilter("");
      qc.invalidateQueries({ queryKey: ["admin-notifications"] });
      qc.invalidateQueries({ queryKey: ["notifications"] }); // refresh bell badges
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const shown = accounts.filter(
    (a) => !filter.trim() || `${a.name} ${a.email}`.toLowerCase().includes(filter.trim().toLowerCase())
  );
  const canSend = title.trim().length > 0 && body.trim().length > 0 && (mode !== "users" || picked.size > 0);
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl bg-white/85 p-4 ring-1 ring-black/5">
        <p className="font-bold text-black">New notification</p>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs text-black/60">Send to</Label>
            <Select value={target} onValueChange={setTarget}>
              <SelectTrigger className="bg-white" aria-label="Notification recipients">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NOTIF_TARGETS.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-black/60">Title</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="e.g. New edition out now"
              className="bg-white"
              aria-label="Notification title"
            />
          </div>
        </div>

        {mode === "users" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-black/60">Recipients — {picked.size} selected</Label>
              {picked.size > 0 && (
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setPicked(new Set())}>
                  Clear selection
                </Button>
              )}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-black/35" />
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Search name or email"
                className="bg-white pl-8"
                aria-label="Search accounts"
              />
            </div>
            <ul className="max-h-56 divide-y divide-black/5 overflow-y-auto rounded-xl bg-white ring-1 ring-black/10">
              {shown.map((a) => (
                <li key={a.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-black/[0.03]">
                    <input
                      type="checkbox"
                      className="h-4 w-4 shrink-0 accent-primary"
                      checked={picked.has(a.id)}
                      onChange={() => toggle(a.id)}
                      aria-label={`Include ${a.name}`}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm text-black">
                      {a.name} <span className="text-black/45">· {a.email}</span>
                    </span>
                    <Badge value={a.role} style={roleStyle} />
                  </label>
                </li>
              ))}
              {shown.length === 0 && <li className="px-3 py-4 text-sm text-black/50">No accounts match.</li>}
            </ul>
          </div>
        )}

        <div className="space-y-1.5">
          <Label className="text-xs text-black/60">Message</Label>
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2000}
            placeholder="What do you want to tell them?"
            className="min-h-[96px] bg-white"
            aria-label="Notification message"
          />
          <p className="text-right text-[11px] text-black/40">{body.length}/2000</p>
        </div>

        {/* marketing image: shown in-app and as the big picture in the tray */}
        <div className="space-y-1.5">
          <Label className="text-xs text-black/60">Image (optional)</Label>
          {imageId ? (
            <div className="flex items-center gap-3 rounded-xl bg-white p-2 ring-1 ring-black/10">
              <img
                src={imgSrc(imageId)}
                alt="Notification attachment preview"
                className="h-16 w-28 shrink-0 rounded-lg object-cover ring-1 ring-black/10"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-black">Attached</p>
                <p className="text-xs text-black/50">Shows in full at the top of every alert and as the big picture in the notification tray.</p>
              </div>
              <Button size="sm" variant="ghost" className="text-black/45 hover:text-red-600" onClick={() => setImageId(null)}>
                Remove
              </Button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <UploadButton kind="notification" label="Attach image" onUploaded={(r) => setImageId(r.id)} />
              <p className="text-[11px] text-black/45">
                Readers see the whole image — full alert width, nothing cropped. Wide banners (about 2:1, e.g. 1200×600) also look best in the phone's system tray.
              </p>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-black/60">Tap destination (optional)</Label>
          <Input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="Where tapping the notification goes, e.g. https://example.com/promo"
            className="bg-white"
            aria-label="Notification link URL"
          />
          <p className="text-[11px] text-black/45">
            Full URL starting with http:// or https://. Tapping the notification in the phone's tray — and the attached image in the in-app alerts list — opens this address. Without it, tapping the tray notification simply opens the app.
          </p>
        </div>

        <Button className="gap-1.5" disabled={!canSend || send.isPending} onClick={() => send.mutate()}>
          <Send className="h-4 w-4" /> Send notification
        </Button>
      </div>

      <div className="space-y-2">
        <p className="font-bold text-black">Recently sent</p>
        {!recent || recent.length === 0 ? (
          <p className="text-sm text-black/50">Nothing sent yet.</p>
        ) : (
          <ul className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-white/85 ring-1 ring-black/5">
            {recent.map((n) => (
              <li key={n.id} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  {n.imageId && (
                    <img
                      src={imgSrc(n.imageId)}
                      alt=""
                      loading="lazy"
                      className="h-9 w-14 shrink-0 rounded-md object-cover ring-1 ring-black/10"
                    />
                  )}
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-black">{n.title}</p>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${n.read ? "bg-black/5 text-black/50" : "bg-emerald-100 text-emerald-800"}`}>
                    {n.read ? "read" : "new"}
                  </span>
                  <span className="shrink-0 text-xs text-black/45">{fmtDate(n.createdAt)}</span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs text-black/60">{n.body}</p>
                {n.linkUrl && (
                  <p className="mt-0.5 truncate text-xs text-primary">↳ taps open {n.linkUrl}</p>
                )}
                <p className="mt-0.5 truncate text-xs text-black/45">
                  to {n.user.name} · {n.user.email} · {n.user.role}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function PagesAdmin() {
  const { data: termsOfUse } = useQuery({ queryKey: ["page", "terms-of-use"], queryFn: () => api<PageRow>("/api/pages/terms-of-use") });
  const { data: terms } = useQuery({ queryKey: ["page", "terms"], queryFn: () => api<PageRow>("/api/pages/terms") });
  const { data: privacy } = useQuery({ queryKey: ["page", "privacy"], queryFn: () => api<PageRow>("/api/pages/privacy") });
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <PageEditor slug="terms-of-use" label="Terms of Use" row={termsOfUse} />
      <PageEditor slug="terms" label="Terms and Conditions" row={terms} />
      <PageEditor slug="privacy" label="Privacy Policy" row={privacy} />
    </div>
  );
}

function PageEditor({ slug, label, row }: { slug: string; label: string; row?: PageRow }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const t = title ?? row?.title ?? "";
  const c = content ?? row?.content ?? "";
  const save = useMutation({
    mutationFn: () => withBusy("Saving…", () => put("/api/admin/pages", { slug, title: t, content: c })),
    onSuccess: () => {
      toast.success(`${label} saved.`);
      qc.invalidateQueries({ queryKey: ["page", slug] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <div className="space-y-2 rounded-2xl bg-white/85 p-4 ring-1 ring-black/5">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4 text-primary" />
        <p className="font-bold text-black">{label}</p>
        {row ? <span className="ml-auto text-xs text-black/45">updated {fmtDate(row.updatedAt)}</span> : null}
      </div>
      <Input value={t} onChange={(e) => setTitle(e.target.value)} className="bg-white" aria-label={`${label} title`} />
      <Textarea value={c} onChange={(e) => setContent(e.target.value)} className="min-h-[220px] font-mono text-xs bg-white" aria-label={`${label} content`} />
      <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
    </div>
  );
}
