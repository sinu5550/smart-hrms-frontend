'use client';

import { toast } from "@/lib/toast";
import React, { useState, useEffect, useMemo } from "react";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import Image from "next/image";
import { useAuth } from "@/components/auth/AuthProvider";
import { useOrganization, useRegistrations, useUpdateRegistrationStatus } from "@/hooks";
import {
  FileSignature,
  Copy,
  Check,
  ExternalLink,
  Users,
  Clock,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  QrCode,
  Calendar,
  Phone,
  Mail,
  MapPin,
  Building2,
  Share2,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export default function EmployeeRegistrationAdminPage() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const { data: orgData } = useOrganization();
  const org = orgData || user?.organization;
  const tenantSlug = org?.slug || org?.id || "";

  const [copied, setCopied] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { data: registrations = [], isLoading, refetch } = useRegistrations(selectedStatus === "ALL" ? undefined : selectedStatus);
  const updateStatusMutation = useUpdateRegistrationStatus();

  const [formUrl, setFormUrl] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined" && tenantSlug) {
      // If running locally (localhost / 127.0.0.1), use official cloud domain https://app.creativeboxbd.com
      // so applicants / new employees can access and submit the form from their phones/devices anywhere!
      const isLocalHost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      const baseUrl = isLocalHost ? "https://app.creativeboxbd.com" : window.location.origin;
      setFormUrl(`${baseUrl}/${tenantSlug}/forms/employee-registration`);
    }
  }, [tenantSlug]);

  const handleCopyLink = () => {
    if (!formUrl) return;
    navigator.clipboard.writeText(formUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const pendingCount = registrations.filter((r) => r.status === "PENDING").length;
  const enlistedCount = registrations.filter((r) => r.status === "ENLISTED").length;
  const rejectedCount = registrations.filter((r) => r.status === "REJECTED").length;

  // Filter registrations by search query
  const filteredRegistrations = useMemo(() => {
    if (!Array.isArray(registrations)) return [];
    const q = searchQuery.toLowerCase().trim();
    if (!q) return registrations;
    return registrations.filter((r) => {
      return (
        (r.fullName || "").toLowerCase().includes(q) ||
        (r.email || "").toLowerCase().includes(q) ||
        (r.phone || "").toLowerCase().includes(q) ||
        (r.departmentName || "").toLowerCase().includes(q) ||
        (r.designationName || "").toLowerCase().includes(q) ||
        (r.gender || "").toLowerCase().includes(q) ||
        (r.bloodGroup || "").toLowerCase().includes(q)
      );
    });
  }, [registrations, searchQuery]);

  // Reset to page 1 when filter, search, or pageSize changes
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedStatus, searchQuery, pageSize]);

  // Pagination calculations
  const totalItems = filteredRegistrations.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (validCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedRegistrations = filteredRegistrations.slice(startIndex, endIndex);

  const handleReject = async (id: string) => {
    if (!(await confirm({ title: "Decline this registration?", message: "The applicant will not be enlisted.", tone: "danger", confirmText: "Yes, decline" }))) return;
    try {
      await updateStatusMutation.mutateAsync({ id, status: "REJECTED" });
      toast.success("Registration declined.");
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update registration status.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-800 flex items-center gap-2">
            <FileSignature className="w-5 h-5 text-emerald-700" />
            Employee Self-Registration Portal
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Share tenant-isolated registration links with incoming personnel to fill up onboarding profiles and auto-provision into HRMS.
          </p>
        </div>
      </div>

      {/* Shareable Link Banner Card */}
      <div className="hero-panel text-white rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[11px] font-semibold border border-emerald-500/30">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Multi-Tenant Public Form</span>
            </div>
            <h3 className="text-base font-bold text-white tracking-tight">
              Share Onboarding Form with Prospective Hires
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              New employees fill out personal details, blood group, address, emergency contact, and upload their photo (automatically optimized under 200KB). You can then import them into the Enlist Drawer with 1 click.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              onClick={handleCopyLink}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs h-9 px-4 rounded-lg flex items-center gap-2 shadow-sm transition active:scale-95"
            >
              {copied ? <Check className="w-4 h-4 text-white" /> : <Copy className="w-4 h-4 text-white" />}
              <span>{copied ? "Link Copied!" : "Copy Form Link"}</span>
            </Button>
            <a
              href={formUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold flex items-center gap-1.5 border border-slate-600 transition"
              title="Open form in new tab"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview</span>
            </a>
          </div>
        </div>

        {/* URL Box */}
        <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-700/80 flex items-center justify-between gap-3 font-mono text-xs text-emerald-300 break-all select-all">
          <span className="truncate">{formUrl || "Generating isolated registration URL..."}</span>
          <button
            onClick={handleCopyLink}
            className="text-slate-400 hover:text-white p-1 rounded transition shrink-0"
            title="Copy URL"
          >
            <Copy className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Pending Review</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-1">{pendingCount}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Enlisted as Employees</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-1">{enlistedCount}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Rejected / Archived</span>
            <XCircle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-1">{rejectedCount}</p>
        </div>
      </div>

      {/* Submissions Section */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Submitted Registration Applications</h3>
            <p className="text-xs text-slate-500">
              Applications waiting to be enrolled via the <b>Enlist New Employee</b> drawer.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            {/* Search Box */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search applicant, email, phone..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 w-full sm:w-56 text-slate-800"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                >
                  &times;
                </button>
              )}
            </div>

            {/* Status Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 shrink-0">
              {["ALL", "PENDING", "ENLISTED", "REJECTED"].map((st) => (
                <button
                  key={st}
                  onClick={() => setSelectedStatus(st)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                    selectedStatus === st
                      ? "bg-white text-slate-800 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {st.charAt(0) + st.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading registrations...</div>
        ) : filteredRegistrations.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-2">
            <Users className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-xs font-medium text-slate-600">
              {searchQuery ? "No matching registration submissions found." : "No registration submissions found."}
            </p>
            <p className="text-[11px] text-slate-400">
              {searchQuery ? "Try searching with a different applicant name or keyword." : "Share the form link with new hires to receive applications here."}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="py-3 px-4">Applicant</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Preferred Unit</th>
                    <th className="py-3 px-4">Submitted Date</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedRegistrations.map((reg) => (
                    <tr key={reg.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {reg.avatarUrl ? (
                            <img
                              src={reg.avatarUrl}
                              alt={reg.fullName}
                              className="w-8 h-8 rounded-full object-cover border border-slate-200"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs">
                              {reg.fullName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-slate-800">{reg.fullName}</p>
                            <p className="text-[11px] text-slate-400">
                              {reg.gender || "Gender N/A"} &bull; Blood: {reg.bloodGroup || "N/A"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          <p className="text-slate-700 flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            <span>{reg.email}</span>
                          </p>
                          {reg.phone && (
                            <p className="text-slate-500 flex items-center gap-1.5 font-mono text-[11px]">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              <span>{reg.phone}</span>
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-700">
                          <p className="font-medium">{reg.departmentName || "General"}</p>
                          <p className="text-[11px] text-slate-400">{reg.designationName || "Staff"}</p>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {new Date(reg.createdAt).toLocaleDateString("en-US", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            reg.status === "PENDING"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : reg.status === "ENLISTED"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                          }`}
                        >
                          {reg.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {reg.status === "PENDING" && (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleReject(reg.id)}
                              className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            >
                              Decline
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="p-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-2 flex-wrap">
                <span>Showing</span>
                <strong className="text-slate-800 font-bold">
                  {totalItems === 0 ? 0 : startIndex + 1}–{endIndex}
                </strong>
                <span>of</span>
                <strong className="text-slate-800 font-bold">{totalItems}</strong>
                <span>applications</span>

                <span className="text-slate-300 mx-1">|</span>

                <label className="flex items-center gap-1.5 text-slate-500">
                  <span>Per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="bg-white border border-slate-200 rounded-md px-2 py-0.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-600 cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </label>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(1)}
                    disabled={validCurrentPage === 1}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition text-slate-700"
                    title="First Page"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={validCurrentPage === 1}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition text-slate-700"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  {/* Page numbers */}
                  <div className="flex items-center gap-1 px-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((p) => {
                        return p === 1 || p === totalPages || Math.abs(p - validCurrentPage) <= 1;
                      })
                      .map((p, idx, arr) => {
                        const prev = arr[idx - 1];
                        const showEllipsis = prev && p - prev > 1;
                        return (
                          <React.Fragment key={p}>
                            {showEllipsis && <span className="px-1 text-slate-400">...</span>}
                            <button
                              type="button"
                              onClick={() => setCurrentPage(p)}
                              className={`w-7 h-7 rounded-md font-bold text-xs transition flex items-center justify-center ${
                                validCurrentPage === p
                                  ? "bg-emerald-700 text-white shadow-xs"
                                  : "bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
                              }`}
                            >
                              {p}
                            </button>
                          </React.Fragment>
                        );
                      })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={validCurrentPage === totalPages}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition text-slate-700"
                    title="Next Page"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={validCurrentPage === totalPages}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition text-slate-700"
                    title="Last Page"
                  >
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

