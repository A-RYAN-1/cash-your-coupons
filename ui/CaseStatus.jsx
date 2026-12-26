import React from "react";
import { Pill } from "./core";

export const CASE_STATUS = {
  open: ["Open", "warn"],
  upheld: ["Upheld", "good"],
  rejected: ["Rejected", "bad"],
  withdrawn: ["Withdrawn", undefined],
};

export function CaseStatus({ status }) {
  const [label, tone] = CASE_STATUS[status] ?? [status];
  return <Pill label={label} tone={tone} />;
}
