'use client';

import React, { useState } from 'react';
import { ChatterPanel } from './chatter-panel';

export interface FormActionButton {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}

export interface SmartButton {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  onClick?: () => void;
}

export interface NotebookTab {
  id: string;
  label: string;
  content: React.ReactNode;
}

export interface FormViewShellProps {
  title: string;
  subtitle?: string;
  actions?: FormActionButton[];
  statuses?: Array<{ id: string; label: string }>;
  activeStatus?: string;
  onStatusClick?: (statusId: string) => void;
  smartButtons?: SmartButton[];
  leftFields: React.ReactNode;
  rightFields: React.ReactNode;
  tabs?: NotebookTab[];
  chatter?: { resModel: string; resId: string };
}

export function FormViewShell({
  title,
  subtitle,
  actions = [],
  statuses = [],
  activeStatus,
  onStatusClick,
  smartButtons = [],
  leftFields,
  rightFields,
  tabs = [],
  chatter,
}: FormViewShellProps) {
  const [activeTab, setActiveTab] = useState(tabs[0]?.id || '');

  return (
    <>
      {/* Full-width action bar aligned with the list control panel */}
      <div className="flex min-h-[61px] w-full flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              disabled={action.disabled}
              onClick={action.onClick}
              className={`inline-flex h-8 items-center justify-center rounded-md border px-3 text-xs font-semibold transition disabled:opacity-50 ${
                action.variant === 'primary'
                  ? 'border-transparent bg-[#714b67] text-white hover:bg-[#5e3d56]'
                  : action.variant === 'danger'
                    ? 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {action.label}
            </button>
          ))}
        </div>

        {statuses.length > 0 && (
          <div className="inline-flex overflow-hidden rounded-md border border-slate-300 text-xs">
            {statuses.map((st) => {
              const isActive = st.id === activeStatus;
              if (onStatusClick) {
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      if (!isActive) onStatusClick(st.id);
                    }}
                    className={`border-r border-slate-200 px-3 py-1 font-medium transition last:border-r-0 ${
                      isActive
                        ? 'bg-[#714b67] text-white'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              }
              return (
                <span
                  key={st.id}
                  className={`border-r border-slate-200 px-3 py-1 font-medium last:border-r-0 ${
                    isActive
                      ? 'bg-[#714b67] text-white'
                      : 'bg-slate-50 text-slate-500'
                  }`}
                >
                  {st.label}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex min-h-[calc(100vh-10rem)] flex-col lg:h-[calc(100vh-10rem)] lg:flex-row">
        {/* Main Form Area */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Form Sheet */}
        <div className="flex min-h-0 flex-1">
          <div className="h-full w-full flex-1 rounded-xl border border-slate-200 bg-white shadow-sm">
            {/* Smart Buttons Bar */}
            {smartButtons.length > 0 && (
              <div className="flex flex-wrap justify-end gap-2 border-b border-slate-100 px-6 py-3">
                {smartButtons.map((sb) => (
                  <button
                    key={sb.label}
                    type="button"
                    onClick={sb.onClick}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-left transition hover:border-[#714b67]/40 hover:bg-white"
                  >
                    {sb.icon && (
                      <span className="text-[#714b67]">{sb.icon}</span>
                    )}
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {sb.value}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {sb.label}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="p-6">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900">{title}</h2>
                {subtitle && (
                  <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="space-y-3">{leftFields}</div>
                <div className="space-y-3">{rightFields}</div>
              </div>

              {/* Notebook Tabs */}
              {tabs.length > 0 && (
                <div className="mt-8">
                  <div className="flex border-b border-slate-200">
                    {tabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`-mb-px border-b-2 px-4 py-2 text-xs font-semibold transition ${
                          activeTab === tab.id
                            ? 'border-[#714b67] text-[#714b67]'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="pt-4">
                    {tabs.find((t) => t.id === activeTab)?.content}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        </div>

        {/* Right Column: Chatter Panel */}
        {chatter && (
        <div className="h-full w-full shrink-0 lg:w-96">
            <ChatterPanel resModel={chatter.resModel} resId={chatter.resId} />
          </div>
        )}
      </div>
    </>
  );
}
