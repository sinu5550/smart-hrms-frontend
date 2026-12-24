'use client';

import { toast } from "@/lib/toast";
import { normalizeGender } from "@/lib/utils";
import React, { useState, useEffect } from "react";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Employee, EmploymentStatus } from "@/services/employee.service";
import { CloudinaryService } from "@/services/cloudinary.service";
import { useUpdateEmployee, useDepartments, useShifts, useRoles, useDesignations } from "@/hooks";
import { parseApiError } from "@/services/api";
import { X, Upload, Check, AlertCircle, Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/shared/ScrollArea";
import { PhoneInputWithCountry } from "@/components/shared/PhoneInputWithCountry";

const editEmployeeSchema = z.object({
  employeeId: z.string().optional(),
  fullName: z.string().min(2, "Name is required"),
  email: z.string().email("Invalid business email"),
  phone: z.string().min(10, "Phone number must be at least 10-11 digits"),
  newPassword: z.string().optional(),
  departmentId: z.string().optional(),
  designationId: z.string().optional(),
  shiftId: z.string().optional(),
  customRoleId: z.string().optional(),
  bloodGroup: z.string().optional(),
  dateOfBirth: z.string().optional(),
  joiningDate: z.string().optional(),
  gender: z.string().optional(),
  nidOrPassport: z.string().optional(),
  presentAddress: z.string().optional(),
  permanentAddress: z.string().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContactPhone: z.string().optional(),
  emergencyContactRelation: z.string().optional(),
});

type EditFormData = z.infer<typeof editEmployeeSchema>;

interface Props {
  employee: Employee | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const EmployeeEditModal: React.FC<Props> = ({ employee, isOpen, onClose, onSuccess }) => {
  const { data: departments = [] } = useDepartments();
  const { data: designations = [] } = useDesignations();
  const { data: shifts = [] } = useShifts();
  const { data: roles = [] } = useRoles();
  const updateEmployeeMutation = useUpdateEmployee();

  const [departmentIdValue, setDepartmentIdValue] = useState<string>("");
  const [designationIdValue, setDesignationIdValue] = useState<string>("");
  const [shiftIdValue, setShiftIdValue] = useState<string>("");
  const [workModeValue, setWorkModeValue] = useState<"OFFICE" | "REMOTE">("OFFICE");
  const [customRoleIdValue, setCustomRoleIdValue] = useState<string>("");
  const [bloodGroupValue, setBloodGroupValue] = useState("");
  const [phoneValue, setPhoneValue] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    watch,
    formState: { errors },
    reset,
  } = useForm<EditFormData>({
    resolver: zodResolver(editEmployeeSchema),
  });

  useEffect(() => {
    if (employee && isOpen) {
      reset({
        employeeId: employee.employeeId || "",
        fullName: employee.fullName || "",
        email: employee.email || "",
        phone: employee.phone || "",
        departmentId: employee.departmentId || "",
        designationId: employee.designationId || "",
        shiftId: employee.shiftId || "",
        customRoleId: employee.customRoleId || "",
        bloodGroup: employee.bloodGroup || "",
        dateOfBirth: (employee as any).dateOfBirth ? String((employee as any).dateOfBirth).slice(0, 10) : "",
        gender: normalizeGender((employee as any).gender),
        joiningDate: (employee as any).joiningDate ? String((employee as any).joiningDate).slice(0, 10) : "",
        nidOrPassport: (employee as any).nidOrPassport || "",
        presentAddress: (employee as any).presentAddress || "",
        permanentAddress: (employee as any).permanentAddress || "",
        emergencyContactName: (employee as any).emergencyContactName || "",
        emergencyContactPhone: (employee as any).emergencyContactPhone || "",
        emergencyContactRelation: (employee as any).emergencyContactRelation || "",
      });
      setDepartmentIdValue(employee.departmentId || "");
      setDesignationIdValue(employee.designationId || "");
      setShiftIdValue(employee.shiftId || "");
      setWorkModeValue((employee as any).workMode === "REMOTE" ? "REMOTE" : "OFFICE");
      setCustomRoleIdValue(employee.customRoleId || "");
      setBloodGroupValue(employee.bloodGroup || "");
      setPhoneValue(employee.phone || "");
      setAvatarPreview(employee.avatarUrl || null);
      setAvatarFile(null);
      setFormError(null);
    }
  }, [employee, isOpen, reset]);

  if (!isOpen || !employee) return null;

  const handleDownloadAvatar = async () => {
    if (!avatarPreview) return;
    try {
      const res = await fetch(avatarPreview);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const cleanId = (employee?.employeeId || "employee").replace(/[^a-zA-Z0-9_-]/g, "");
      link.download = `${cleanId}_face.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch {
      window.open(avatarPreview, "_blank");
    }
  };

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 3 * 1024 * 1024) {
        toast.error("File size exceeds 3MB limit.");
        return;
      }
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const onSubmit = async (data: EditFormData) => {
    setFormError(null);
    try {
      let avatarUrl = employee.avatarUrl;
      if (avatarFile) {
        try {
          avatarUrl = await CloudinaryService.uploadImage(avatarFile, "hrms/employee-avatars");
        } catch (uploadErr) {
          console.warn("Avatar upload failed:", uploadErr);
        }
      }

      const payload: any = {
        ...data,
        password: data.newPassword?.trim() ? data.newPassword.trim() : undefined,
        departmentId: departmentIdValue || null,
        designationId: designationIdValue || null,
        shiftId: shiftIdValue || undefined,
        workMode: workModeValue,
        customRoleId: customRoleIdValue || undefined,
        bloodGroup: bloodGroupValue || undefined,
        avatarUrl: avatarUrl || undefined,
      };

      if (!payload.nidOrPassport || typeof payload.nidOrPassport !== "string" || !payload.nidOrPassport.trim()) {
        payload.nidOrPassport = null;
      } else {
        payload.nidOrPassport = payload.nidOrPassport.trim();
      }

      if (!payload.phone || typeof payload.phone !== "string" || !payload.phone.trim()) {
        payload.phone = null;
      } else {
        payload.phone = payload.phone.trim();
      }

      await updateEmployeeMutation.mutateAsync({
        id: employee.id,
        payload,
      });

      toast.success("Employee details saved.");
      onSuccess();
    } catch (err) {
      const errorMessage = parseApiError(err);
      const lower = errorMessage.toLowerCase();
      if (lower.includes("employee id") || lower.includes("employeeid")) {
        setError("employeeId", { message: errorMessage });
      } else if (lower.includes("email")) {
        setError("email", { message: errorMessage });
      } else if (lower.includes("phone")) {
        setError("phone", { message: errorMessage });
      } else {
        setFormError(errorMessage);
      }
    }
  };

  const isSaving = updateEmployeeMutation.isPending;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent showCloseButton={false} className="max-w-2xl max-h-[90vh] flex flex-col p-0 rounded-lg overflow-hidden shadow-xl border border-slate-200 bg-white">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-slate-50/50">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-800">
              Edit Employee &bull; <span className="font-mono text-emerald-700">{employee.employeeId}</span>
            </DialogTitle>
          </DialogHeader>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </Button>
        </div>

        <ScrollArea className="flex-1 p-5 space-y-6">
          <form id="edit-employee-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <label className="flex items-center gap-4 p-3.5 bg-white hover:bg-slate-50/80 border border-slate-200 hover:border-emerald-300 rounded-lg cursor-pointer transition shadow-xs group">
              <input type="file" accept="image/*" onChange={handleAvatarSelect} className="hidden" />
              <div className="w-16 h-16 rounded-lg bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center group-hover:border-emerald-300 transition">
                {avatarPreview ? (
                  <Image src={avatarPreview} alt="Preview" width={64} height={64} unoptimized className="w-full h-full object-cover" />
                ) : (
                  <Upload className="w-6 h-6 text-slate-400 group-hover:text-emerald-600 transition" />
                )}
              </div>
              <div className="flex-1">
                <div className="text-xs font-bold text-slate-800 group-hover:text-emerald-700 transition flex items-center gap-1.5">
                  <span>Change Profile Picture</span>
                  <span className="text-[10px] font-normal text-slate-400">(Click anywhere in this box)</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">PNG, JPG, or WEBP up to 3MB</p>
                {avatarPreview && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      handleDownloadAvatar();
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md shadow-xs transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Face Photo</span>
                  </button>
                )}
              </div>
            </label>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">
                    Employee ID (Work / Terminal ID)
                  </label>
                  <Input
                    value={employee.employeeId || ""}
                    disabled
                    readOnly
                    className="mt-1 h-10 rounded-lg font-mono font-bold text-slate-600 bg-slate-100 cursor-not-allowed select-none border-slate-200"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Employee ID cannot be edited because biometric templates on hardware are anchored to this ID.
                  </p>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Full Legal Name *</label>
                  <Input {...register("fullName")} className="mt-1 h-10 rounded-lg" />
                  {errors.fullName && <p className="text-[10px] text-rose-700 mt-1">{errors.fullName.message}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Work Email *</label>
                  <Input {...register("email")} className="mt-1 h-10 rounded-lg" />
                  {errors.email && <p className="text-[10px] text-rose-700 mt-1">{errors.email.message}</p>}
                </div>
                <div>
                  <PhoneInputWithCountry
                    value={phoneValue}
                    onChange={(val, isValid) => {
                      setPhoneValue(val);
                      setValue("phone", val);
                      if (val && !isValid) {
                        setError("phone", { message: "Invalid phone number for selected country." });
                      } else {
                        clearErrors("phone");
                      }
                    }}
                    error={errors.phone?.message}
                  />
                </div>
              </div>

              {/* Password Reset / Change Field for Authorized Personnel */}
              <div className="p-3 bg-amber-50/60 border border-amber-200/80 rounded-lg space-y-1.5">
                <label className="text-[11px] font-bold text-amber-950 flex items-center gap-1.5">
                  <span>Reset / Change Password</span>
                  <span className="text-[10px] font-normal text-amber-700">(Leave blank to keep current password)</span>
                </label>
                <Input
                  {...register("newPassword")}
                  type="password"
                  autoComplete="new-password"
                  placeholder="Enter new employee password (min 6 chars)..."
                  className="h-9 text-xs rounded-lg bg-white border-amber-200 focus:border-amber-500 focus:ring-amber-500/20"
                />
              </div>

              {roles.length > 0 && (
                <div>
                  <label className="text-[11px] font-semibold text-slate-800 flex items-center justify-between">
                    <span>Workplace Role Preset <span className="text-slate-400 font-normal">(Auto-syncs permissions)</span></span>
                  </label>
                  <Select
                    value={customRoleIdValue || undefined}
                    onValueChange={(value) => {
                      setCustomRoleIdValue(value);
                      setValue("customRoleId", value);
                    }}
                    triggerClassName="mt-1 h-10 rounded-lg"
                    placeholder="Select Role Preset"
                    options={[
                      { value: "", label: "No Custom Preset" },
                      ...roles.map((r: any) => ({ value: r.id, label: `${r.name} (${r.permissions?.length || 0} permissions)` })),
                    ]}
                  />
                </div>
              )}

              {/* Department & Designation Side-by-Side */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Department</label>
                  <Select
                    value={departmentIdValue || undefined}
                    onValueChange={(value) => {
                      setDepartmentIdValue(value);
                      setValue("departmentId", value);
                    }}
                    triggerClassName="mt-1 h-10 rounded-lg"
                    placeholder="Select Department"
                    options={[
                      { value: "", label: "No Department" },
                      ...departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` })),
                    ]}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Designation</label>
                  <Select
                    value={designationIdValue || undefined}
                    onValueChange={(value) => {
                      setDesignationIdValue(value);
                      setValue("designationId", value);
                    }}
                    triggerClassName="mt-1 h-10 rounded-lg"
                    placeholder="Select Designation"
                    options={[
                      { value: "", label: "No Designation" },
                      ...designations.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` })),
                    ]}
                  />
                </div>
              </div>

              {/* Work Mode */}
              <div>
                <label className="text-[11px] font-semibold text-slate-800">Work Mode</label>
                <Select
                  value={workModeValue}
                  onValueChange={(value) => setWorkModeValue(value === "REMOTE" ? "REMOTE" : "OFFICE")}
                  triggerClassName="mt-1 h-10 rounded-lg"
                  options={[
                    { value: "OFFICE", label: "From Office" },
                    { value: "REMOTE", label: "Work From Home" },
                  ]}
                />
              </div>

              {/* Office Shift Schedule */}
              <div>
                <label className="text-[11px] font-semibold text-slate-800">Office Shift</label>
                <Select
                  value={shiftIdValue || undefined}
                  onValueChange={(value) => {
                    setShiftIdValue(value);
                    setValue("shiftId", value);
                  }}
                  triggerClassName="mt-1 h-10 rounded-lg"
                  placeholder="Select Shift"
                  options={[
                    { value: "", label: "Default Office Shift" },
                    ...shifts.map((s) => ({
                      value: s.id,
                      label: `${s.shiftName} (${s.startTime} - ${s.endTime})${s.isDefault ? " [Default]" : ""}`,
                    })),
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Date of Birth</label>
                  <Input type="date" {...register("dateOfBirth")} className="mt-1 h-10 rounded-lg text-xs" />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Gender</label>
                  <Select
                    value={watch("gender") || undefined}
                    onValueChange={(val) => setValue("gender", val)}
                    triggerClassName="mt-1 h-10 rounded-lg"
                    placeholder="Select gender"
                    options={[
                      { value: "Male", label: "Male" },
                      { value: "Female", label: "Female" },
                      { value: "Other", label: "Other" },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Joining Date</label>
                  <Input type="date" {...register("joiningDate")} className="mt-1 h-10 rounded-lg text-xs" />
                  <p className="text-[10px] text-slate-500 mt-0.5">Used for payroll (first month salary is prorated)</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Blood Group</label>
                  <Select
                    value={bloodGroupValue || undefined}
                    onValueChange={(value) => {
                      setBloodGroupValue(value);
                      setValue("bloodGroup", value);
                    }}
                    triggerClassName="mt-1 h-10 rounded-lg"
                    placeholder="Select blood group"
                    options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => ({ value: bg, label: bg }))}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">NID / Passport No</label>
                  <Input {...register("nidOrPassport")} placeholder="e.g. 1990123456789" className="mt-1 h-10 rounded-lg text-xs" />
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Present Address</label>
                  <Textarea {...register("presentAddress")} rows={2} className="mt-1 rounded-lg" />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-800">Permanent Address</label>
                  <Textarea {...register("permanentAddress")} rows={2} className="mt-1 rounded-lg" />
                </div>
              </div>

              <div className="p-3 bg-white/60 border border-slate-200 rounded-lg space-y-3">
                <p className="text-[11px] font-bold text-slate-800">Emergency Contact</p>
                <div className="grid grid-cols-3 gap-2">
                  <Input {...register("emergencyContactName")} placeholder="Name" className="h-9 rounded-lg px-2.5 text-xs" />
                  <Input {...register("emergencyContactPhone")} placeholder="Phone" className="h-9 rounded-lg px-2.5 text-xs" />
                  <Input {...register("emergencyContactRelation")} placeholder="Relation" className="h-9 rounded-lg px-2.5 text-xs" />
                </div>
              </div>
            </div>
          </form>
        </ScrollArea>

        <div className="px-5 py-3.5 border-t border-slate-100 flex gap-2 shrink-0 bg-slate-50/50">
          <Button onClick={onClose} type="button" variant="outline" className="h-10 flex-1 rounded-lg">
            Cancel
          </Button>
          <Button form="edit-employee-form" type="submit" disabled={isSaving} className="h-10 flex-1 rounded-lg">
            {isSaving ? "Saving Changes..." : "Save Details"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
