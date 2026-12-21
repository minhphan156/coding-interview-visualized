"use client";

import { RefreshCw } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PlanningEntry, updatePlanningEntries, usePlanningEntries, getUncompletedProblems } from "@/lib/planning";
import { dayKey } from "@/lib/day-key";
import { problems } from "@/problems";
import { useDoneProblems } from "@/lib/progress";
import type { Problem } from "@/lib/viz/types";


function ProblemSelector({ 
  selected, 
  onSelect,
  done,
  entries,
  todayEntry
}: { 
  selected: string[], 
  onSelect: (problems: string[]) => void,
  done: Record<string, number>,
  entries: PlanningEntry[],
  todayEntry: PlanningEntry
}) {
  const [search, setSearch] = useState("");
  const [manualSlug, setManualSlug] = useState(""); // For manual override
  
  const uncompletedProblems = getUncompletedProblems(problems, done, [todayEntry, ...entries]);
  const availableProblems = problems.filter(p => {
    if (!uncompletedProblems.includes(p.slug)) return false; // Only show uncompleted
    return p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.number?.toString().includes(search) ||
      p.pattern.toLowerCase().includes(search.toLowerCase()) ||
      p.tags.some(tag => tag.toLowerCase().includes(search.toLowerCase()));
  });

  const toggleProblem = (slug: string) => {
    if (selected.includes(slug)) {
      onSelect(selected.filter((s: string) => s !== slug));
    } else {
      onSelect([...selected, slug]);
    }
  };

  const handleManualAdd = () => {
    const slug = manualSlug.trim().toLowerCase();
    if (slug && !selected.includes(slug) && problems.some(p => p.slug === slug)) {
      onSelect([...selected, slug]);
      setManualSlug("");
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <input
          type="text"
          placeholder="Search problems..."
          value={search}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>
      <div className="max-h-64 overflow-y-auto rounded-md border border-input bg-background">
        {availableProblems.slice(0, 10).map(p => (
          <div
            key={p.slug}
            className="flex items-center space-x-2 p-2 hover:bg-muted cursor-pointer"
            onClick={() => toggleProblem(p.slug)}
          >
            <div className={`w-4 h-4 rounded border-2 flex items-center justify-center ${selected.includes(p.slug) ? 'bg-primary border-primary' : 'border-input'}`}>
              {selected.includes(p.slug) && <div className="w-2 h-2 bg-primary-foreground rounded-full" />}
            </div>
            <span className="text-sm">{p.number}. {p.title}</span>
          </div>
        ))}
      </div>
      {/* Manual override - add any problem by slug */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Manual Override (add any problem by slug):</label>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Enter problem slug (e.g., two-sum)"
            value={manualSlug}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setManualSlug(e.target.value)}
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          />
          <Button
            size="sm"
            onClick={handleManualAdd}
            disabled={!manualSlug.trim()}
            className="whitespace-nowrap"
          >
            Add
          </Button>
        </div>
      </div>
    </div>
  );
}

// Keep the prerender and hydration snapshots identical before reading the browser clock.
const getPrerenderDate = () => "2026-01-01";
// Local calendar day (device timezone), matching progress dayKey.
const getCurrentLocalDate = () => dayKey(new Date());
const subscribeToDate = () => () => {};

type PlanningSection = Exclude<keyof PlanningEntry, "date">;

export function DailyPlanningCard() {
  const today = useSyncExternalStore(subscribeToDate, getCurrentLocalDate, getPrerenderDate);
  const [editedTargetDate, setEditedTargetDate] = useState<string | null>(null);
  const targetDate = editedTargetDate ?? today;
  const [priorDate, setPriorDate] = useState<string>(""); // Date for new entry
  const [priorLeetCode, setPriorLeetCode] = useState<string>(""); // Prior leetcode slugs
  const [priorBackendTasks, setPriorBackendTasks] = useState<string>(""); // Prior backend tasks
  const entries = usePlanningEntries();
  const done = useDoneProblems(); // Get completed problems
  
  // Add new entry for a prior date
  const addPriorEntry = () => {
    const date = priorDate.trim();
    if (!date) return;
    
    // Parse leetcode problems - validate against known problems
    const validProblems = priorLeetCode
      .split(",")
      .map(s => s.trim().toLowerCase())
      .filter(s => s && problems.some((p: Problem) => p.slug === s));
    
    // Parse backend tasks
    const tasks = priorBackendTasks
      .split(",")
      .map(s => s.trim())
      .filter(s => s);
    
    const newEntry: PlanningEntry = {
      date,
      leetcode: { problems: validProblems, minutes: 30, completed: true }, // Mark as completed to inform suggestions
      systemDesign: { topic: "Review system design", notes: [], completed: true },
      backendProject: { project: "MUSE Project", tasks, completed: true },
      review: { completed: true, notes: "" },
    };
    
    // Check if entry for this date already exists
    const existingIndex = entries.findIndex((e: PlanningEntry) => e.date === date);
    const newEntries = existingIndex >= 0
      ? entries.map((e: PlanningEntry, i: number) => i === existingIndex ? newEntry : e)
      : [...entries, newEntry];
    
    updatePlanningEntries(newEntries);
    
    // Reset form
    setPriorDate("");
    setPriorLeetCode("");
    setPriorBackendTasks("");
  };
  
  let todayEntry = entries.find((e: PlanningEntry) => e.date === targetDate);
  
  // Create default entry if none exists for target date
  if (!todayEntry) {
    todayEntry = {
      date: targetDate,
      leetcode: { problems: [], minutes: 30, completed: false },
      systemDesign: { topic: "System Design Basics", notes: [], completed: false },
      backendProject: { project: "MUSE Project", tasks: [], completed: false },
      review: { completed: false, notes: "" },
    };
  }
  
  const [expanded, setExpanded] = useState<string | null>(null);

  const updateEntry = (update: Partial<PlanningEntry>) => {
    const newEntries = entries.map((e: PlanningEntry) => {
      if (e.date !== today) return e;
      const updated = { ...e };
      // Update the section if provided
      if (update.leetcode !== undefined) updated.leetcode = update.leetcode;
      if (update.systemDesign !== undefined) updated.systemDesign = update.systemDesign;
      if (update.backendProject !== undefined) updated.backendProject = update.backendProject;
      if (update.review !== undefined) updated.review = update.review;
      return updated;
    });
    updatePlanningEntries(newEntries);
  };

  const toggleExpand = (section: string) => {
    setExpanded(expanded === section ? null : section);
  };

  const toggleSectionComplete = (section: PlanningSection) => {
    const newEntries = entries.map((e: PlanningEntry) => {
      if (e.date !== today) return e;
      const sectionData = e[section];
      return {
        ...e,
        [section]: {
          ...sectionData,
          completed: !sectionData.completed
        }
      };
    });
    updatePlanningEntries(newEntries);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Daily Study Plan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Baseline Loader - for loading historical study data */}
          <div className="border rounded-lg p-4 bg-muted/30">
            <h3 className="font-medium mb-3">Historical Baseline</h3>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm font-medium">Load from date:</label>
              <input
                type="text"
                placeholder="YYYY-MM-DD"
                value={targetDate}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEditedTargetDate(e.target.value)}
                className="min-w-[9.5rem] flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <Button
                size="sm"
                onClick={() => {
                  const existing = entries.find((e: PlanningEntry) => e.date === targetDate);
                  if (existing) {
                    // Update today entry with loaded baseline
                    const newEntries = entries.map((e: PlanningEntry) =>
                      e.date === today ? { ...existing, date: today } : e
                    );
                    updatePlanningEntries(newEntries);
                  } else {
                    // Create new entry for today with default values
                    const newEntry: PlanningEntry = {
                      date: today,
                      leetcode: { problems: [], minutes: 30, completed: false },
                      systemDesign: { topic: "System Design Basics", notes: [], completed: false },
                      backendProject: { project: "MUSE Project", tasks: [], completed: false },
                      review: { completed: false, notes: "" },
                    };
                    updatePlanningEntries([...entries, newEntry]);
                  }
                }}
              >
                Load Baseline
              </Button>
              <span className="text-xs text-muted-foreground">
                This sets today&apos;s plan from a previous date&apos;s data
              </span>
            </div>
          </div>
          
          {/* LeetCode Section */}
          <div className="border rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium flex items-center gap-2">
                <span className="w-2 h-2 bg-blue-500 rounded-full" />
                LeetCode Coding Practice
              </h3>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => toggleSectionComplete("leetcode")}
                className="h-6 text-xs"
              >
                {todayEntry.leetcode.completed ? "Undo" : "Mark Complete"}
              </Button>
            </div>
            
            <div className="mb-3">
              <div className="flex items-center gap-2 mb-2">
                <label className="text-sm font-medium">Target time:</label>
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={todayEntry.leetcode.minutes}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    const minutes = Math.min(180, Math.max(1, parseInt(e.target.value) || 0));
                    updateEntry({ leetcode: { ...todayEntry.leetcode, minutes } });
                  }}
                  className="w-20 rounded-md border border-input bg-background px-2 py-1 text-sm"
                />
                <span className="text-sm text-muted-foreground">minutes</span>
              </div>
              
              <div className="flex items-center gap-2 mb-2">
                <label className="text-sm font-medium">Problems:</label>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => toggleExpand("leetcode")}
                  className="h-6 text-xs"
                >
                  {expanded === "leetcode" ? "Hide" : "Select"} Problems
                </Button>
              </div>
              
              {todayEntry.leetcode.problems.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {todayEntry.leetcode.problems.map((slug: string, idx: number) => {
                    const problem = problems.find(p => p.slug === slug);
                    return (
                      <span key={idx} className="inline-flex items-center rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-700/10">
                        {problem ? `${problem.number}. ${problem.title}` : slug}
                        <button
                          onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
                            e.preventDefault();
                            updateEntry({
                              leetcode: {
                                ...todayEntry.leetcode,
                                problems: todayEntry.leetcode.problems.filter((s: string) => s !== slug)
                              }
                            });
                          }}
                          className="ml-1 inline-flex h-3 w-3 items-center justify-center rounded-full bg-blue-200 text-blue-700 hover:bg-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                        >
                          <span className="sr-only">Remove</span>
                          <svg className="h-2 w-2" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {expanded === "leetcode" && (
              <div className="mt-2 border-t pt-4 animate-in fade-in slide-in-from-top-2">
                <ProblemSelector 
                  selected={todayEntry.leetcode.problems}
                  onSelect={(problems: string[]) => updateEntry({ leetcode: { ...todayEntry.leetcode, problems } })}
                  done={done}
                  entries={entries}
                  todayEntry={todayEntry}
                />
              </div>
            )}
          </div>

          {/* System Design Section */}
          <div className="border rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium flex items-center gap-2">
                <span className="w-2 h-2 bg-emerald-500 rounded-full" />
                System Design Practice
              </h3>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => toggleSectionComplete("systemDesign")}
                className="h-6 text-xs"
              >
                {todayEntry.systemDesign.completed ? "Undo" : "Mark Complete"}
              </Button>
            </div>
            
            <div className="mb-3">
              <div className="flex items-center gap-2 mb-2">
                <label className="text-sm font-medium">Topic:</label>
                <input
                  type="text"
                  value={todayEntry.systemDesign.topic}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateEntry({ systemDesign: { ...todayEntry.systemDesign, topic: e.target.value } })}
                  className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
              
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium">Notes:</label>
                <textarea
                  value={todayEntry.systemDesign.notes.join("\n")}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => updateEntry({ systemDesign: { ...todayEntry.systemDesign, notes: e.target.value.split("\n").filter((line: string) => line.trim() !== "") } })}
                  placeholder="Enter key points or notes..."
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-h-[60px]"
                />
              </div>
            </div>
          </div>

          {/* Backend Project Section */}
          <div className="border rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium flex items-center gap-2">
                <span className="w-2 h-2 bg-amber-500 rounded-full" />
                Backend Project (MUSE)
              </h3>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => toggleSectionComplete("backendProject")}
                className="h-6 text-xs"
              >
                {todayEntry.backendProject.completed ? "Undo" : "Mark Complete"}
              </Button>
            </div>
            
            <div className="mb-3">
              <div className="flex items-center gap-2 mb-2">
                <label className="text-sm font-medium">Project:</label>
                <select
                  value={todayEntry.backendProject.project}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => updateEntry({ backendProject: { ...todayEntry.backendProject, project: e.target.value } })}
                  className="rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="MUSE Project">MUSE Project</option>
                  <option value="AWS Setup">AWS Setup</option>
                  <option value="API Development">API Development</option>
                  <option value="SQL Practice">SQL Practice</option>
                </select>
              </div>
              
              <div className="flex items-start gap-2">
                <label className="text-sm font-medium mt-2">Tasks:</label>
                <textarea
                  value={todayEntry.backendProject.tasks.join("\n")}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => updateEntry({ backendProject: { ...todayEntry.backendProject, tasks: e.target.value.split("\n").filter((line: string) => line.trim() !== "") } })}
                  placeholder="Enter tasks, one per line..."
                  className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-h-[80px]"
                />
              </div>
            </div>
          </div>

          {/* Review Section */}
          <div className="border rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium flex items-center gap-2">
                <span className="w-2 h-2 bg-purple-500 rounded-full" />
                Daily Review & Reflection
              </h3>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => toggleSectionComplete("review")}
                className="h-6 text-xs"
              >
                {todayEntry.review.completed ? "Undo" : "Mark Complete"}
              </Button>
            </div>
            
            <div className="mb-3">
              <div className="flex items-start gap-2">
                <label className="text-sm font-medium mt-2">Reflection notes:</label>
                <textarea
                  value={todayEntry.review.notes}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => updateEntry({ review: { ...todayEntry.review, notes: e.target.value } })}
                  placeholder="What did you learn today? What would you improve?"
                  className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-h-[100px]"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Add Prior Study Entry - for entering historical study data */}
      <Card>
        <CardHeader>
          <CardTitle>Enter Prior Study</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="border rounded-lg p-4">
            <h3 className="font-medium mb-3">Add Study Entry for a Different Date</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium">Date:</label>
                <input
                  type="text"
                  placeholder="YYYY-MM-DD"
                  value={priorDate}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPriorDate(e.target.value)}
                  className="rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">LeetCode Problems (comma-separated slugs):</label>
                <input
                  type="text"
                  placeholder="two-sum, merge-strings-alternately"
                  value={priorLeetCode}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPriorLeetCode(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Backend Project Tasks (comma-separated):</label>
                <input
                  type="text"
                  placeholder="Implement API, Write SQL queries"
                  value={priorBackendTasks}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPriorBackendTasks(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
              <Button
                size="sm"
                onClick={() => addPriorEntry()}
                disabled={!priorDate.trim()}
                className="mt-2"
              >
                Save Prior Entry
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      
      <div className="flex justify-center gap-2">
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Reload Data
        </Button>
      </div>
    </div>
  );
}
