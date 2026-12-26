import { useEffect, useState } from 'react';
import PrintSizer, { printCellFont } from '../components/PrintSizer';
import { supabase } from '../lib/supabase';
import { answer, together, useLoad } from '../lib/useLoad';
import { LoadButton, LoadNotice } from '../components/common/Loading';

// Finance, Fee structure: the voteheads, and what each class pays. Moved here from
// Settings.jsx as it was. It gets its new look with the other pages of Finance.
const FeeStructure = ({ schoolConfig }) => {
  const schoolId = schoolConfig?.id || null;

  // The letterhead of the printed fee structure.
  const [schoolInfo, setSchoolInfo] = useState(null);
  const infoLoad = useLoad(schoolId, () => answer(
    supabase.from('school_information').select('*').eq('school_id', schoolId).single()
  ), setSchoolInfo);

  // --- Fee Structure State ---
  // voteheads + feeStructures are loaded from / persisted to Supabase.
  const [voteheads, setVoteheads] = useState([]);
  const [newVotehead, setNewVotehead] = useState({ code: "", description: "", applies_to: "all" });

  // Fee Structure has two sub-tabs: the votehead catalog and level pricing.
  const [feeSubTab, setFeeSubTab] = useState("voteheads");

  // Inline votehead editing (rename / re-scope).
  const [editingVoteheadId, setEditingVoteheadId] = useState(null);
  const [voteheadEdit, setVoteheadEdit] = useState({ code: "", description: "", applies_to: "all" });

  // Human labels for votehead scoping (who gets billed).
  const APPLIES_TO_LABEL = { all: "All students", boarders: "Boarders only", day: "Day scholars only" };
  const APPLIES_TO_BADGE = {
    all: { bg: "#EEF1F4", fg: "#4A4A6A", icon: "👥", text: "All students" },
    boarders: { bg: "#EAF2FA", fg: "#1A5F9C", icon: "🛏", text: "Boarders" },
    day: { bg: "#FEF6E7", fg: "#8A6A1F", icon: "☀", text: "Day scholars" },
  };

  // Pricing is keyed per GRADE × CATEGORY: "g10|all", "g10|<categoryId>", ...
  // Each item: { id (fee_structure id), voteheadId, t1, t2, t3, status }
  const [feeStructures, setFeeStructures] = useState({});
  const [pricingBand, setPricingBand] = useState("sss");   // display grouping
  const [activeGrade, setActiveGrade] = useState("g10");   // the priced grade
  const [activeCategory, setActiveCategory] = useState("all"); // 'all' | category id
  const [feeCategories, setFeeCategories] = useState([]);  // Day/Boarder + specials
  const [feeYear, setFeeYear] = useState(new Date().getFullYear());

  // CBC bands drive the Level -> Grade selection.
  const PRICING_BANDS = {
    pp:        { label: "Pre-Primary",       grades: ["pp1", "pp2"] },
    lower_pri: { label: "Lower Primary",     grades: ["g1", "g2", "g3"] },
    upper_pri: { label: "Upper Primary",     grades: ["g4", "g5", "g6"] },
    jss:       { label: "Junior Secondary",  grades: ["g7", "g8", "g9"] },
    sss:       { label: "Senior Secondary",  grades: ["g10", "g11", "g12", "f3", "f4"] },
  };
  const GRADE_LABELS = {
    pp1: "PP1", pp2: "PP2",
    g1: "Grade 1", g2: "Grade 2", g3: "Grade 3", g4: "Grade 4", g5: "Grade 5", g6: "Grade 6",
    g7: "Grade 7", g8: "Grade 8", g9: "Grade 9", g10: "Grade 10", g11: "Grade 11", g12: "Grade 12",
    f3: "Form 3", f4: "Form 4",
  };
  const CATEGORY_ICON = { day: "☀", boarder: "🛏", special: "⭐" };
  const sheetKey = (grade, cat) => `${grade}|${cat || 'all'}`;

  // fee_structures rows -> the { "grade|category": [items] } shape the pricing
  // grid reads. Shared by the initial fetch and the "Copy To Other Classes" refresh.
  const buildFeeSheets = (rows) => {
    const bySheet = {};
    (rows || []).forEach(row => {
      const k = sheetKey(row.fee_level, row.category_id);
      (bySheet[k] = bySheet[k] || []).push({
        id: row.id,
        voteheadId: row.votehead_id,
        categoryId: row.category_id || null,
        t1: Number(row.t1),
        t2: Number(row.t2),
        t3: Number(row.t3),
        status: row.status || 'published',
      });
    });
    return bySheet;
  };

  const voteheadsLoad = useLoad(schoolId, () => answer(
    supabase.from('voteheads').select('*').eq('school_id', schoolId)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true })
  ), (rows) => setVoteheads(rows || []));

  const categoriesLoad = useLoad(schoolId, () => answer(
    supabase.from('fee_categories').select('*').eq('school_id', schoolId)
      .order('is_system', { ascending: false })
      .order('created_at', { ascending: true })
  ), (rows) => setFeeCategories(rows || []));

  const pricesLoad = useLoad(schoolId && `${schoolId} ${feeYear}`, () => answer(
    supabase.from('fee_structures').select('*').eq('school_id', schoolId).eq('year', feeYear)
  ), (rows) => setFeeStructures(buildFeeSheets(rows)));

  // Everything the printed fee structure needs, the letterhead included.
  const feeSheetLoad = together(infoLoad, voteheadsLoad, categoriesLoad, pricesLoad);
  const [newFeeItem, setNewFeeItem] = useState({ voteheadId: "", t1: "", t2: "", t3: "" });

  const handleAddVotehead = async () => {
    if (!newVotehead.code.trim() || !newVotehead.description.trim()) return;
    try {
      const { data, error } = await supabase
        .from('voteheads')
        .insert([{
          school_id: schoolConfig.id,
          code: newVotehead.code.trim().toUpperCase(),
          description: newVotehead.description.trim(),
          applies_to: newVotehead.applies_to || 'all',
          display_order: voteheads.length,
        }])
        .select()
        .single();
      if (error) throw error;
      setVoteheads(prev => [...prev, data]);
      setNewVotehead({ code: "", description: "", applies_to: "all" });
    } catch (err) {
      alert(err.code === '23505'
        ? `A votehead with code "${newVotehead.code.toUpperCase()}" already exists.`
        : 'Failed to add votehead: ' + err.message);
    }
  };

  const removeVotehead = async (id) => {
    try {
      // Once a votehead is used in any year's fee structure (or, later, on
      // invoices/payments) it must be archived — not deleted — so history
      // stays intact. Unused voteheads can still be hard-deleted.
      const { count, error: countErr } = await supabase
        .from('fee_structures')
        .select('*', { count: 'exact', head: true })
        .eq('votehead_id', id);
      if (countErr) throw countErr;

      if (count > 0) {
        if (!confirm('This votehead is used in a fee structure, so it will be archived instead of deleted. It stops billing but keeps past records intact. Continue?')) return;
        const { error } = await supabase.from('voteheads').update({ is_active: false }).eq('id', id);
        if (error) throw error;
        setVoteheads(prev => prev.map(v => v.id === id ? { ...v, is_active: false } : v));
      } else {
        if (!confirm('Delete this votehead?')) return;
        const { error } = await supabase.from('voteheads').delete().eq('id', id);
        if (error) throw error;
        setVoteheads(prev => prev.filter(v => v.id !== id));
      }
    } catch (err) {
      alert('Failed to remove votehead: ' + err.message);
    }
  };

  const startEditVotehead = (vh) => {
    setEditingVoteheadId(vh.id);
    setVoteheadEdit({ code: vh.code, description: vh.description, applies_to: vh.applies_to || 'all' });
  };

  const saveVoteheadEdit = async () => {
    const code = voteheadEdit.code.trim().toUpperCase();
    const description = voteheadEdit.description.trim();
    if (!code || !description) { alert('Code and description are required.'); return; }
    try {
      const { error } = await supabase
        .from('voteheads')
        .update({ code, description, applies_to: voteheadEdit.applies_to })
        .eq('id', editingVoteheadId);
      if (error) throw error;
      setVoteheads(prev => prev.map(v => v.id === editingVoteheadId
        ? { ...v, code, description, applies_to: voteheadEdit.applies_to } : v));
      setEditingVoteheadId(null);
    } catch (err) {
      alert(err.code === '23505'
        ? `A votehead with code "${code}" already exists.`
        : 'Failed to save votehead: ' + err.message);
    }
  };

  // Move a votehead up/down. Order controls both display and — crucially —
  // the priority in which a payment clears charges (top = cleared first).
  // We renumber every row's display_order AND priority to its new index so
  // the ordering is consistent with the billing/allocation logic.
  const moveVotehead = async (id, dir) => {
    const active = voteheads.filter(v => v.is_active !== false);
    const idx = active.findIndex(v => v.id === id);
    const swapWith = idx + dir;
    if (idx < 0 || swapWith < 0 || swapWith >= active.length) return;

    const reordered = [...active];
    [reordered[idx], reordered[swapWith]] = [reordered[swapWith], reordered[idx]];

    // Optimistic UI: archived rows keep their place at the end.
    const archived = voteheads.filter(v => v.is_active === false);
    setVoteheads([...reordered.map((v, i) => ({ ...v, display_order: i, priority: i })), ...archived]);

    try {
      await Promise.all(reordered.map((v, i) =>
        supabase.from('voteheads').update({ display_order: i, priority: i }).eq('id', v.id)
      ));
    } catch (err) {
      alert('Failed to reorder: ' + err.message);
      voteheadsLoad.reload();
    }
  };

  // votehead id -> how many fee-structure rows (any level/year) reference it.
  const [voteheadUsage, setVoteheadUsage] = useState({});
  useEffect(() => {
    if (!schoolConfig?.id) return;
    (async () => {
      const { data } = await supabase
        .from('fee_structures')
        .select('votehead_id')
        .eq('school_id', schoolConfig.id);
      const counts = {};
      (data || []).forEach(r => { counts[r.votehead_id] = (counts[r.votehead_id] || 0) + 1; });
      setVoteheadUsage(counts);
    })();
  }, [schoolConfig?.id, feeStructures]);

  // The sheet being edited: current grade × current category.
  const activeSheetKey = sheetKey(activeGrade, activeCategory === 'all' ? null : activeCategory);
  const activeSheet = feeStructures[activeSheetKey] || [];
  const sharedSheet = feeStructures[sheetKey(activeGrade, null)] || [];

  // Publish state is per GRADE + YEAR (all its categories together): a grade's
  // structure is "draft" if any of its rows are draft. New rows inherit it.
  const levelIsDraft = Object.entries(feeStructures)
    .filter(([k]) => k.startsWith(`${activeGrade}|`))
    .some(([, items]) => items.some(i => i.status === 'draft'));

  const setLevelStatus = async (newStatus) => {
    try {
      const { error } = await supabase
        .from('fee_structures')
        .update({ status: newStatus })
        .eq('school_id', schoolConfig.id)
        .eq('fee_level', activeGrade)
        .eq('year', feeYear);
      if (error) throw error;
      setFeeStructures(prev => {
        const next = { ...prev };
        Object.keys(next).forEach(k => {
          if (k.startsWith(`${activeGrade}|`)) next[k] = next[k].map(i => ({ ...i, status: newStatus }));
        });
        return next;
      });
    } catch (err) {
      alert('Failed to change publish state: ' + err.message);
    }
  };

  // --- Copy this grade's entire fee structure (all categories) to other grades ---
  const [showCopyStructure, setShowCopyStructure] = useState(false);
  const [copyTargets, setCopyTargets] = useState([]); // grade codes
  const [isCopyingStructure, setIsCopyingStructure] = useState(false);

  const sourceStructureRows = Object.entries(feeStructures)
    .filter(([k]) => k.startsWith(`${activeGrade}|`))
    .flatMap(([, items]) => items);

  const toggleCopyTarget = (grade) => setCopyTargets(prev =>
    prev.includes(grade) ? prev.filter(g => g !== grade) : [...prev, grade]);

  const handleCopyStructure = async () => {
    if (!copyTargets.length) return;
    if (sourceStructureRows.length === 0) {
      alert(`${GRADE_LABELS[activeGrade]} has no fee structure yet — nothing to copy.`);
      return;
    }
    const targetLabels = copyTargets.map(g => GRADE_LABELS[g]).join(', ');
    const ok = window.confirm(
      `Copy the ${GRADE_LABELS[activeGrade]} fee structure (${sourceStructureRows.length} item${sourceStructureRows.length === 1 ? '' : 's'}, all categories, year ${feeYear}) to: ${targetLabels}?\n\n` +
      `⚠️ WARNING: any existing ${feeYear} fee structure already set for ${targetLabels} will be REPLACED.`
    );
    if (!ok) return;

    setIsCopyingStructure(true);
    try {
      for (const target of copyTargets) {
        // Clean replace so the target ends up an exact copy (same unique
        // constraint as the manual editor: school+level+category+votehead+year).
        const { error: delErr } = await supabase
          .from('fee_structures')
          .delete()
          .eq('school_id', schoolConfig.id)
          .eq('fee_level', target)
          .eq('year', feeYear);
        if (delErr) throw delErr;

        const payload = sourceStructureRows.map(r => ({
          school_id: schoolConfig.id,
          fee_level: target,
          category_id: r.categoryId,
          votehead_id: r.voteheadId,
          year: feeYear,
          t1: r.t1, t2: r.t2, t3: r.t3,
          status: r.status,
        }));
        const { data, error } = await supabase.from('fee_structures').insert(payload).select();
        if (error) throw error;
        if (!data || data.length !== payload.length) {
          throw new Error(`Copy to ${GRADE_LABELS[target]} was not fully persisted (expected ${payload.length}, stored ${data?.length || 0}).`);
        }
      }

      // Re-read everything for this year so the grid reflects the true saved state.
      const { data: fresh, error: freshErr } = await supabase
        .from('fee_structures')
        .select('*')
        .eq('school_id', schoolConfig.id)
        .eq('year', feeYear);
      if (freshErr) throw freshErr;
      setFeeStructures(buildFeeSheets(fresh));

      alert(`✓ Fee structure copied to ${targetLabels}.`);
      setShowCopyStructure(false);
      setCopyTargets([]);
    } catch (err) {
      alert('Failed to copy fee structure: ' + err.message);
    } finally {
      setIsCopyingStructure(false);
    }
  };

  const handleAddFeeItem = async () => {
    if (!newFeeItem.voteheadId) return;
    try {
      const catId = activeCategory === 'all' ? null : activeCategory;
      const { data, error } = await supabase
        .from('fee_structures')
        .insert([{
          school_id: schoolConfig.id,
          fee_level: activeGrade,
          category_id: catId,
          votehead_id: newFeeItem.voteheadId,
          year: feeYear,
          t1: parseFloat(newFeeItem.t1) || 0,
          t2: parseFloat(newFeeItem.t2) || 0,
          t3: parseFloat(newFeeItem.t3) || 0,
          status: levelIsDraft ? 'draft' : 'published',
        }])
        .select()
        .single();
      if (error) throw error;
      const item = {
        id: data.id,
        voteheadId: data.votehead_id,
        categoryId: data.category_id || null,
        t1: Number(data.t1),
        t2: Number(data.t2),
        t3: Number(data.t3),
        status: data.status || 'published',
      };
      setFeeStructures(prev => ({
        ...prev,
        [activeSheetKey]: [...(prev[activeSheetKey] || []), item]
      }));
      setNewFeeItem({ voteheadId: "", t1: "", t2: "", t3: "" });
    } catch (err) {
      alert(err.code === '23505'
        ? 'This votehead is already priced on this sheet for this grade and year. Delete it first to change the amounts.'
        : (err.message || '').includes('row-level security')
          ? 'Your sign-in session appears to have expired. Refresh the page (or sign out and back in) and try again.'
          : 'Failed to add fee item: ' + err.message);
    }
  };

  const removeFeeItem = async (id) => {
    try {
      const { error } = await supabase.from('fee_structures').delete().eq('id', id);
      if (error) throw error;
      setFeeStructures(prev => ({
        ...prev,
        [activeSheetKey]: (prev[activeSheetKey] || []).filter(item => item.id !== id)
      }));
    } catch (err) {
      alert('Failed to delete fee item: ' + err.message);
    }
  };

  // Inline editing of a priced row's term amounts.
  const [editingFeeItemId, setEditingFeeItemId] = useState(null);
  const [feeItemEdit, setFeeItemEdit] = useState({ t1: "", t2: "", t3: "" });

  const startEditFeeItem = (item) => {
    setEditingFeeItemId(item.id);
    setFeeItemEdit({ t1: String(item.t1), t2: String(item.t2), t3: String(item.t3) });
  };

  const saveFeeItemEdit = async () => {
    const t1 = parseFloat(feeItemEdit.t1) || 0;
    const t2 = parseFloat(feeItemEdit.t2) || 0;
    const t3 = parseFloat(feeItemEdit.t3) || 0;
    if (t1 < 0 || t2 < 0 || t3 < 0) { alert('Amounts cannot be negative.'); return; }
    try {
      const { error } = await supabase
        .from('fee_structures')
        .update({ t1, t2, t3 })
        .eq('id', editingFeeItemId);
      if (error) throw error;
      setFeeStructures(prev => ({
        ...prev,
        [activeSheetKey]: (prev[activeSheetKey] || []).map(i =>
          i.id === editingFeeItemId ? { ...i, t1, t2, t3 } : i),
      }));
      setEditingFeeItemId(null);
    } catch (err) {
      alert('Failed to save amounts: ' + err.message);
    }
  };

  // "+ New structure": a named special-case category (e.g. "Mid-term joiners").
  const handleAddSpecialCategory = async () => {
    const name = window.prompt('Name the special fee structure (e.g. "Mid-term joiners", "Staff children"):');
    if (name === null) return;
    if (!name.trim() || name.trim().length < 3) { alert('Give it a name of at least 3 characters.'); return; }
    try {
      const { data, error } = await supabase
        .from('fee_categories')
        .insert([{ school_id: schoolConfig.id, name: name.trim(), kind: 'special' }])
        .select()
        .single();
      if (error) throw error;
      setFeeCategories(prev => [...prev, data]);
      setActiveCategory(data.id);
    } catch (err) {
      alert(err.code === '23505'
        ? `A structure named "${name.trim()}" already exists.`
        : 'Failed to create structure: ' + err.message);
    }
  };

  // Effective bill for any (grade, category): shared rows, overridden per
  // votehead by the category's own rows, plus category-only extras.
  const effectiveSheetFor = (grade, cat) => {
    const shared = feeStructures[sheetKey(grade, null)] || [];
    if (cat === 'all') return shared;
    const merged = new Map();
    shared.forEach(i => merged.set(i.voteheadId, { ...i, source: 'shared' }));
    (feeStructures[sheetKey(grade, cat)] || []).forEach(i => merged.set(i.voteheadId, { ...i, source: 'category' }));
    return [...merged.values()];
  };
  const effectiveSheet = effectiveSheetFor(activeGrade, activeCategory);

  // What the pricing grid displays: for a category, the FULL effective bill —
  // inherited shared rows (read-only, overridable) alongside the category's
  // own rows — so the grid always matches the printed report.
  const vhOrderIdx = new Map(voteheads.map((v, i) => [v.id, i]));
  const displaySheet = (activeCategory === 'all'
    ? activeSheet.map(i => ({ ...i, source: 'category' }))
    : effectiveSheet
  ).slice().sort((a, b) => (vhOrderIdx.get(a.voteheadId) ?? 999) - (vhOrderIdx.get(b.voteheadId) ?? 999));

  // Turn an inherited shared row into a category override: copy it onto the
  // category sheet, then open it for editing immediately.
  const overrideInheritedRow = async (item) => {
    try {
      const { data, error } = await supabase
        .from('fee_structures')
        .insert([{
          school_id: schoolConfig.id,
          fee_level: activeGrade,
          category_id: activeCategory,
          votehead_id: item.voteheadId,
          year: feeYear,
          t1: item.t1, t2: item.t2, t3: item.t3,
          status: levelIsDraft ? 'draft' : 'published',
        }])
        .select()
        .single();
      if (error) throw error;
      const newItem = {
        id: data.id, voteheadId: data.votehead_id, categoryId: data.category_id,
        t1: Number(data.t1), t2: Number(data.t2), t3: Number(data.t3),
        status: data.status || 'published',
      };
      setFeeStructures(prev => ({
        ...prev,
        [activeSheetKey]: [...(prev[activeSheetKey] || []), newItem],
      }));
      startEditFeeItem(newItem);
    } catch (err) {
      alert((err.message || '').includes('row-level security')
        ? 'Your sign-in session appears to have expired. Refresh the page and try again.'
        : 'Failed to override: ' + err.message);
    }
  };

  // ---- Fee structure exports: ALL price sheets of the chosen level — the
  //      "All students" sheet plus every category (Boarder / Day Scholar /
  //      specials) that prices anything, labelled, in grade order. Category
  //      sections show the EFFECTIVE bill (inherited shared charges merged in).

  const exportRowsForLevel = () => {
    const vhOrder = new Map(voteheads.map((v, i) => [v.id, i]));
    const mapRows = (items) => items
      .slice()
      .sort((a, b) => (vhOrder.get(a.voteheadId) ?? 999) - (vhOrder.get(b.voteheadId) ?? 999))
      .map(item => {
        const vh = voteheads.find(v => v.id === item.voteheadId);
        return {
          code: vh?.code || '—',
          description: vh?.description || 'Unknown votehead',
          t1: item.t1, t2: item.t2, t3: item.t3,
          total: item.t1 + item.t2 + item.t3,
        };
      });
    const withTotals = (rows) => {
      const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
      return { rows, t1: sum('t1'), t2: sum('t2'), t3: sum('t3'), total: sum('total') };
    };

    const grades = PRICING_BANDS[pricingBand].grades.map(g => {
      const sections = [];
      const shared = feeStructures[sheetKey(g, null)] || [];
      if (shared.length) {
        sections.push({ name: 'All Students', inherits: false, ...withTotals(mapRows(shared)) });
      }
      feeCategories.forEach(c => {
        const own = feeStructures[sheetKey(g, c.id)] || [];
        if (own.length) {
          // Effective bill for this category: shared + overrides + extras.
          sections.push({ name: c.name, inherits: shared.length > 0, ...withTotals(mapRows(effectiveSheetFor(g, c.id))) });
        }
      });
      return { grade: g, label: GRADE_LABELS[g], sections };
    });
    return { grades, levelLabel: PRICING_BANDS[pricingBand].label };
  };

  const handleExportFeeStructureExcel = async () => {
    let XLSXLib;
    try {
      XLSXLib = await import('xlsx'); // large, and only needed here
    } catch {
      alert('The export did not start. Check your internet connection, then try again.');
      return;
    }
    const { grades, levelLabel } = exportRowsForLevel();
    const wb = XLSXLib.utils.book_new();
    grades.forEach(g => {
      const aoa = [
        [`${schoolConfig?.schoolName || 'School'} — Fee Structure ${feeYear}`],
        [`${g.label} · ${levelLabel}`],
        [],
      ];
      if (g.sections.length === 0) {
        aoa.push(['No charges priced for this grade yet.']);
      } else {
        g.sections.forEach(sec => {
          aoa.push([`${sec.name}${sec.inherits ? ' (full bill, incl. shared charges)' : ''}`]);
          aoa.push(['Code', 'Votehead', 'Term 1 (KES)', 'Term 2 (KES)', 'Term 3 (KES)', 'Total (KES)']);
          sec.rows.forEach(r => aoa.push([r.code, r.description, r.t1, r.t2, r.t3, r.total]));
          aoa.push(['', 'TOTAL', sec.t1, sec.t2, sec.t3, sec.total]);
          aoa.push([]);
        });
      }
      const ws = XLSXLib.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{ wch: 8 }, { wch: 34 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
      XLSXLib.utils.book_append_sheet(wb, ws, g.label.slice(0, 31));
    });
    const safe = (s) => String(s).replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    XLSXLib.writeFile(wb, `fee_structure_${feeYear}_${safe(levelLabel)}.xlsx`);
  };

  // Print sizing for the fee-structure report.
  const [feePrintScale, setFeePrintScale] = useState(100);
  const [feePrintFont, setFeePrintFont] = useState('auto');

  const handlePrintFeeStructure = () => {
    const { grades, levelLabel } = exportRowsForLevel();
    const w = window.open('', '_blank');
    if (!w) { alert('Allow pop-ups to print the fee structure.'); return; }
    const fmt = (n) => Math.round(Number(n) || 0).toLocaleString();
    const sectionTable = (sec) => `
      <h4>${sec.name}${sec.inherits ? ' <span class="note">(full bill — includes shared charges)</span>' : ''}</h4>
      <table>
        <thead><tr><th>Code</th><th>Votehead</th><th class="num">Term 1</th><th class="num">Term 2</th><th class="num">Term 3</th><th class="num">Total (KES)</th></tr></thead>
        <tbody>
          ${sec.rows.map(r => `<tr><td>${r.code}</td><td>${r.description}</td><td class="num">${fmt(r.t1)}</td><td class="num">${fmt(r.t2)}</td><td class="num">${fmt(r.t3)}</td><td class="num">${fmt(r.total)}</td></tr>`).join('')}
          <tr class="total"><td></td><td>TOTAL</td><td class="num">${fmt(sec.t1)}</td><td class="num">${fmt(sec.t2)}</td><td class="num">${fmt(sec.t3)}</td><td class="num">${fmt(sec.total)}</td></tr>
        </tbody>
      </table>`;
    const gradeBlocks = grades.map(g => `
      <h3>${g.label}</h3>
      ${g.sections.length === 0
        ? '<p class="empty">No charges priced for this grade yet.</p>'
        : g.sections.map(sectionTable).join('')}
    `).join('');
    // School letterhead: logo (base64 from school_information.logo_url),
    // name, contact lines, motto — the printout is an official document.
    const logo = schoolInfo?.logo_url || '';
    const contact1 = [schoolConfig?.address, [schoolConfig?.subCounty, schoolConfig?.county].filter(Boolean).join(', ')]
      .filter(Boolean).join(' · ');
    const contact2 = [
      schoolConfig?.phone ? `Tel: ${schoolConfig.phone}` : '',
      schoolConfig?.email ? `Email: ${schoolConfig.email}` : '',
      schoolInfo?.website || '',
    ].filter(Boolean).join(' · ');
    w.document.write(`<!doctype html><html><head><title>Fee Structure ${feeYear} — ${levelLabel}</title><style>
      body { font-family: Arial, sans-serif; font-size: 12px; color: #111; margin: 26px; zoom: ${feePrintScale / 100}; }
      .letterhead { display: flex; align-items: center; gap: 18px; justify-content: center; }
      .letterhead img { width: 74px; height: 74px; object-fit: contain; }
      .lh-text { text-align: center; }
      .lh-text h2 { margin: 0; font-size: 20px; letter-spacing: 0.5px; text-transform: uppercase; }
      .lh-line { color: #333; font-size: 11px; margin-top: 2px; }
      .motto { font-style: italic; color: #555; font-size: 11px; margin-top: 3px; }
      .lh-rule { border: none; border-top: 3px double #333; margin: 10px 0 8px; }
      .sub { text-align: center; color: #333; margin: 0 0 16px; font-size: 12px; font-weight: bold; letter-spacing: 1px; }
      .gen { text-align: center; color: #777; margin: -12px 0 16px; font-size: 10px; }
      h3 { margin: 22px 0 4px; font-size: 15px; border-bottom: 2px solid #333; padding-bottom: 3px; }
      h4 { margin: 12px 0 4px; font-size: 12.5px; color: #1A5F9C; }
      .note { font-weight: normal; color: #777; font-size: 10.5px; }
      table { width: 100%; border-collapse: collapse; page-break-inside: avoid; margin-bottom: 4px; }
      th, td { border: 1px solid #bbb; padding: ${printCellFont(feePrintFont, 12) <= 9 ? '2px 5px' : '5px 8px'}; text-align: left; font-size: ${printCellFont(feePrintFont, 12)}px; }
      th { background: #f0f0f0; font-size: ${Math.max(8, printCellFont(feePrintFont, 12) - 2)}px; text-transform: uppercase; }
      .num { text-align: right; font-family: 'Courier New', monospace; }
      .total td { font-weight: bold; background: #fafafa; }
      .empty { color: #777; font-style: italic; font-size: 11.5px; }
      .foot { margin-top: 22px; font-size: 11px; color: #333; }
      @media print { .noprint { display: none; } }
    </style></head><body>
      <div class="letterhead">
        ${logo ? `<img src="${logo}" alt="logo" />` : ''}
        <div class="lh-text">
          <h2>${schoolConfig?.schoolName || 'School'}</h2>
          ${contact1 ? `<div class="lh-line">${contact1}</div>` : ''}
          ${contact2 ? `<div class="lh-line">${contact2}</div>` : ''}
          ${schoolInfo?.motto ? `<div class="motto">“${schoolInfo.motto}”</div>` : ''}
        </div>
      </div>
      <hr class="lh-rule" />
      <p class="sub">OFFICIAL FEE STRUCTURE — ${feeYear} · ${levelLabel.toUpperCase()}</p>
      <p class="gen">All categories · generated ${new Date().toLocaleString()}</p>
      ${gradeBlocks}
      ${schoolInfo?.principal_name ? `<p class="foot">Authorised by: ______________________ &nbsp; ${schoolInfo.principal_name}, Principal</p>` : ''}
      <div class="noprint" style="text-align:center;margin-top:18px;">
        <button onclick="window.print()" style="padding:8px 24px;">Print / Save as PDF</button>
      </div>
    </body></html>`);
    w.document.close();
    w.focus();
  };

  /* Shared styles */
  const sectionCardStyle = {
    background: "#FFFFFF",
    border: "1px solid #e6dfd8",
    borderRadius: 16,
    padding: "24px 28px",
    boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
  };

  const sectionTitleStyle = {
    margin: "0 0 8px",
    fontSize: 18,
    fontWeight: 800,
    color: "#2a2421",
    letterSpacing: "-0.01em",
  };


  const inputStyle = {
    width: "100%",
    padding: "14px 16px 14px 44px",
    borderRadius: 12,
    border: "1.5px solid #e6dfd8",
    fontSize: 14,
    color: "#2a2421",
    background: "#ffffff",
    outline: "none",
    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
    boxSizing: "border-box",
    fontFamily: "inherit",
  };

  const labelStyle = {
    display: "block",
    fontSize: 12,
    fontWeight: 700,
    color: "#4A4A6A",
    marginBottom: 10,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  };

  return (
    <div style={{ background: "#fff", border: "1px solid #e6dfd8", borderRadius: 12, padding: "28px" }}>
          <div>
            {/* Page Header */}
            <div style={{
              display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18, flexWrap: "wrap", gap: 16,
            }}>
              <div>
                <p style={{ margin: "8px 0 0", fontSize: 13.5, color: "#8a8fa8", lineHeight: 1.5 }}>
                  {feeSubTab === "voteheads"
                    ? "Define the charges your school bills — order them to set how payments clear."
                    : "Set the per-term amount for each charge, by CBC learning level."}
                </p>
              </div>
              <span style={{
                padding: "8px 14px", background: "#f0f9f4", color: "#1B6B3A", borderRadius: 10,
                fontWeight: 600, fontSize: 12.5, border: "1px solid #cdead9", whiteSpace: "nowrap",
              }}>✓ Changes save automatically</span>
            </div>

            {/* Sub-tab navigation */}
            <div style={{ display: "flex", gap: 8, marginBottom: 22, borderBottom: "1px solid #e6dfd8" }}>
              {[
                { id: "voteheads", label: "🧾 Voteheads", count: voteheads.filter(v => v.is_active !== false).length },
                { id: "pricing", label: "🏫 Level Pricing" },
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => setFeeSubTab(t.id)}
                  style={{
                    padding: "10px 18px", background: "none", border: "none", cursor: "pointer",
                    fontSize: 14, fontWeight: 700, color: feeSubTab === t.id ? "#1B6B3A" : "#8a8fa8",
                    borderBottom: feeSubTab === t.id ? "2.5px solid #1B6B3A" : "2.5px solid transparent",
                    marginBottom: -1,
                  }}
                >
                  {t.label}{t.count != null ? ` (${t.count})` : ""}
                </button>
              ))}
            </div>

            {/* ============ TAB 1: VOTEHEADS (charge catalog) ============ */}
            {feeSubTab === "voteheads" && (
            <div style={{ marginBottom: 24 }}>
              {/* Add Votehead Form for populating the dictionary */}
              <div style={{
                background: "#f5f2eb", border: "1.5px dashed #D0D5DD", borderRadius: 14, padding: "18px 20px", display: "flex", alignItems: "flex-end", gap: 14, flexWrap: "wrap"
              }}>
                <div style={{ width: 120 }}>
                  <label style={labelStyle}>Code</label>
                  <input type="text" placeholder="e.g. TUI" value={newVotehead.code} onChange={(e) => setNewVotehead({ ...newVotehead, code: e.target.value.toUpperCase() })} style={{ ...inputStyle, paddingLeft: 12 }} />
                </div>
                <div style={{ flex: 2, minWidth: 200 }}>
                  <label style={labelStyle}>Description</label>
                  <input type="text" placeholder="e.g. Tuition Fee" value={newVotehead.description} onChange={(e) => setNewVotehead({ ...newVotehead, description: e.target.value })} style={{ ...inputStyle, paddingLeft: 14 }} onKeyDown={(e) => e.key === "Enter" && handleAddVotehead()} />
                </div>
                <div style={{ width: 170 }}>
                  <label style={labelStyle}>Applies To</label>
                  <select
                    value={newVotehead.applies_to}
                    onChange={(e) => setNewVotehead({ ...newVotehead, applies_to: e.target.value })}
                    style={{ ...inputStyle, cursor: "pointer" }}
                  >
                    <option value="all">All students</option>
                    <option value="boarders">Boarders only</option>
                    <option value="day">Day scholars only</option>
                  </select>
                </div>
                <button
                  onClick={handleAddVotehead}
                  style={{
                    padding: "11px 22px", background: "linear-gradient(135deg, #D4AF37, #28a05f)", color: "#fff", border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer", fontSize: 13, boxShadow: "0 2px 6px rgba(27,107,58,0.2)",
                  }}
                >+ Add Votehead</button>
              </div>

              {/* Votehead catalog — table */}
              {voteheads.length === 0 ? (
                <div style={{ marginTop: 16, padding: 30, textAlign: "center", color: "#8a8fa8", fontSize: 13, background: "#faf9f6", borderRadius: 12, border: "1px solid #e6dfd8" }}>
                  No voteheads yet. Add your first charge above (e.g. Tuition, Lunch, Transport).
                </div>
              ) : (
                <div style={{ marginTop: 16, borderRadius: 12, border: "1px solid #e6dfd8", overflow: "hidden" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                    <thead style={{ background: "#f5f2eb", borderBottom: "2px solid #e6dfd8" }}>
                      <tr>
                        <th style={{ padding: "11px 12px", textAlign: "center", fontWeight: 700, color: "#8a8fa8", fontSize: 11, width: 70 }}>ORDER</th>
                        <th style={{ padding: "11px 14px", textAlign: "left", fontWeight: 700, color: "#8a8fa8", fontSize: 11, width: 90 }}>CODE</th>
                        <th style={{ padding: "11px 14px", textAlign: "left", fontWeight: 700, color: "#8a8fa8", fontSize: 11 }}>DESCRIPTION</th>
                        <th style={{ padding: "11px 14px", textAlign: "left", fontWeight: 700, color: "#8a8fa8", fontSize: 11, width: 160 }}>APPLIES TO</th>
                        <th style={{ padding: "11px 14px", textAlign: "center", fontWeight: 700, color: "#8a8fa8", fontSize: 11, width: 90 }}>STATUS</th>
                        <th style={{ padding: "11px 14px", textAlign: "right", fontWeight: 700, color: "#8a8fa8", fontSize: 11, width: 130 }}>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const activeVhs = voteheads.filter(v => v.is_active !== false);
                        const archivedVhs = voteheads.filter(v => v.is_active === false);
                        const ordered = [...activeVhs, ...archivedVhs];
                        return ordered.map((vh, idx) => {
                          const isEditing = editingVoteheadId === vh.id;
                          const archived = vh.is_active === false;
                          const badge = APPLIES_TO_BADGE[vh.applies_to || 'all'];
                          const activeIdx = activeVhs.findIndex(v => v.id === vh.id);
                          const used = voteheadUsage[vh.id] || 0;
                          return (
                            <tr key={vh.id} style={{ borderBottom: "1px solid #f0ece3", background: archived ? "#faf9f6" : (idx % 2 === 0 ? "#fff" : "#fbfaf7"), opacity: archived ? 0.7 : 1 }}>
                              {/* Order controls */}
                              <td style={{ padding: "8px 12px", textAlign: "center" }}>
                                {!archived && !isEditing && (
                                  <div style={{ display: "inline-flex", flexDirection: "column", gap: 1 }}>
                                    <button onClick={() => moveVotehead(vh.id, -1)} disabled={activeIdx === 0}
                                      title="Move up (clears earlier)"
                                      style={{ border: "none", background: "none", cursor: activeIdx === 0 ? "default" : "pointer", color: activeIdx === 0 ? "#d5cfc4" : "#8a8fa8", fontSize: 11, lineHeight: 1, padding: "1px 4px" }}>▲</button>
                                    <button onClick={() => moveVotehead(vh.id, 1)} disabled={activeIdx === activeVhs.length - 1}
                                      title="Move down (clears later)"
                                      style={{ border: "none", background: "none", cursor: activeIdx === activeVhs.length - 1 ? "default" : "pointer", color: activeIdx === activeVhs.length - 1 ? "#d5cfc4" : "#8a8fa8", fontSize: 11, lineHeight: 1, padding: "1px 4px" }}>▼</button>
                                  </div>
                                )}
                              </td>
                              {/* Code */}
                              <td style={{ padding: "10px 14px" }}>
                                {isEditing ? (
                                  <input value={voteheadEdit.code} onChange={(e) => setVoteheadEdit({ ...voteheadEdit, code: e.target.value.toUpperCase() })} style={{ ...inputStyle, padding: "6px 8px", width: 70 }} />
                                ) : (
                                  <span style={{ fontWeight: 800, color: "#2a2421" }}>{vh.code}</span>
                                )}
                              </td>
                              {/* Description */}
                              <td style={{ padding: "10px 14px" }}>
                                {isEditing ? (
                                  <input value={voteheadEdit.description} onChange={(e) => setVoteheadEdit({ ...voteheadEdit, description: e.target.value })} style={{ ...inputStyle, padding: "6px 8px" }} />
                                ) : (
                                  <span style={{ color: "#2a2421", fontWeight: 500 }}>{vh.description}</span>
                                )}
                                {!isEditing && used > 0 && (
                                  <span style={{ marginLeft: 8, fontSize: 10.5, color: "#8a8fa8" }}>· in {used} level{used === 1 ? "" : "s"}</span>
                                )}
                              </td>
                              {/* Applies To */}
                              <td style={{ padding: "10px 14px" }}>
                                {isEditing ? (
                                  <select value={voteheadEdit.applies_to} onChange={(e) => setVoteheadEdit({ ...voteheadEdit, applies_to: e.target.value })} style={{ ...inputStyle, padding: "6px 8px", cursor: "pointer" }}>
                                    <option value="all">All students</option>
                                    <option value="boarders">Boarders only</option>
                                    <option value="day">Day scholars only</option>
                                  </select>
                                ) : (
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700, background: badge.bg, color: badge.fg }}>
                                    {badge.icon} {badge.text}
                                  </span>
                                )}
                              </td>
                              {/* Status */}
                              <td style={{ padding: "10px 14px", textAlign: "center" }}>
                                <span style={{ padding: "3px 10px", borderRadius: 999, fontSize: 10.5, fontWeight: 800, background: archived ? "#F5F6F8" : "#E8F5EE", color: archived ? "#8a8fa8" : "#1B6B3A" }}>
                                  {archived ? "Archived" : "Active"}
                                </span>
                              </td>
                              {/* Actions */}
                              <td style={{ padding: "10px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                                {isEditing ? (
                                  <>
                                    <button onClick={saveVoteheadEdit} style={{ padding: "5px 12px", background: "#1B6B3A", border: "none", borderRadius: 6, fontSize: 11.5, color: "#fff", fontWeight: 700, cursor: "pointer", marginRight: 6 }}>Save</button>
                                    <button onClick={() => setEditingVoteheadId(null)} style={{ padding: "5px 10px", background: "#fff", border: "1px solid #e6dfd8", borderRadius: 6, fontSize: 11.5, color: "#8a8fa8", fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                                  </>
                                ) : archived ? (
                                  <span style={{ fontSize: 11.5, color: "#b8b2a6", fontStyle: "italic" }}>kept for history</span>
                                ) : (
                                  <>
                                    <button onClick={() => startEditVotehead(vh)} title="Edit" style={{ border: "none", background: "none", cursor: "pointer", fontSize: 14, marginRight: 8, opacity: 0.7 }}>✏️</button>
                                    <button onClick={() => removeVotehead(vh.id)} title={used > 0 ? "Archive (in use)" : "Delete"} style={{ border: "none", background: "none", cursor: "pointer", fontSize: 14, color: "#c0392b", opacity: 0.7 }}>{used > 0 ? "🗄️" : "🗑️"}</button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                  <div style={{ padding: "10px 14px", background: "#faf9f6", borderTop: "1px solid #f0ece3", fontSize: 11.5, color: "#8a8fa8" }}>
                    💡 Order matters: when a parent pays, the amount clears charges from the top of this list down.
                  </div>
                </div>
              )}
            </div>
            )}

            {/* ============ TAB 2: LEVEL PRICING ============ */}
            {feeSubTab === "pricing" && (
            <section style={sectionCardStyle}>
              {/* Title row: what you're editing + publish state, exports right */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
               <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                 <h4 style={{ ...sectionTitleStyle, margin: 0 }}>
                   🏫 {GRADE_LABELS[activeGrade]} Fee Structure
                   {activeCategory !== 'all' && (
                     <span style={{ color: "#1A5F9C" }}> · {feeCategories.find(c => c.id === activeCategory)?.name || ''}</span>
                   )}
                 </h4>
                 {feeSheetLoad.status === 'ready' && Object.keys(feeStructures).some(k => k.startsWith(`${activeGrade}|`)) && (
                   <button
                     onClick={() => setLevelStatus(levelIsDraft ? 'published' : 'draft')}
                     title={levelIsDraft
                       ? 'Draft structures do not bill students. Publish to make them count toward balances.'
                       : 'Published structures bill students. Switch to draft to edit without affecting balances.'}
                     style={{
                       padding: "5px 12px", borderRadius: 999, fontSize: 11.5, fontWeight: 800,
                       cursor: "pointer", letterSpacing: "0.03em",
                       border: levelIsDraft ? "1.5px solid #D4AF37" : "1.5px solid #1B6B3A",
                       background: levelIsDraft ? "#FEF6E7" : "#E8F5EE",
                       color: levelIsDraft ? "#8A6A1F" : "#1B6B3A",
                     }}
                   >
                     {levelIsDraft ? '✎ DRAFT — click to publish' : '✓ PUBLISHED'}
                   </button>
                 )}
                 <LoadButton
                   load={feeSheetLoad}
                   onClick={() => { setCopyTargets([]); setShowCopyStructure(true); }}
                   disabled={sourceStructureRows.length === 0}
                   title={sourceStructureRows.length === 0 ? 'This grade has no fee structure yet' : `Copy the ${GRADE_LABELS[activeGrade]} fee structure to other classes`}
                   style={{
                     padding: "5px 12px", borderRadius: 999, fontSize: 11.5, fontWeight: 800,
                     cursor: sourceStructureRows.length === 0 ? "not-allowed" : "pointer",
                     border: "1.5px solid #F0D9B5", background: "#fff", color: sourceStructureRows.length === 0 ? "#c9c4bd" : "#B45309",
                   }}
                 >📋 Copy To Other Classes</LoadButton>
               </div>
               {/* Level report: every grade in the chosen level, ALL categories
                   (All Students / Boarder / Day Scholar / specials), labelled. */}
               <div className="narrow-break" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                 <PrintSizer scale={feePrintScale} setScale={setFeePrintScale} font={feePrintFont} setFont={setFeePrintFont} />
                 <LoadButton
                   load={feeSheetLoad}
                   onClick={handlePrintFeeStructure}
                   title={`Print / save as PDF: all ${PRICING_BANDS[pricingBand].label} grades, every category`}
                   style={{ padding: "8px 14px", background: "#1A5F9C", border: "none", borderRadius: 8, fontSize: 12, color: "#fff", fontWeight: 700, cursor: "pointer" }}
                 >🖨 Print / PDF</LoadButton>
                 <LoadButton
                   load={feeSheetLoad}
                   onClick={handleExportFeeStructureExcel}
                   title={`Download Excel: all ${PRICING_BANDS[pricingBand].label} grades, every category`}
                   style={{ padding: "8px 14px", background: "#1B6B3A", border: "none", borderRadius: 8, fontSize: 12, color: "#fff", fontWeight: 700, cursor: "pointer" }}
                 >⬇ Excel</LoadButton>
               </div>
              </div>

              {/* One clean filter bar: Year · Level · Grade · Applies To */}
              {(() => {
                const filterLabel = { display: "block", fontSize: 10, fontWeight: 800, color: "#8a8fa8", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" };
                const filterSelect = { width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e6dfd8", fontSize: 13, fontWeight: 600, color: "#2a2421", background: "#fff", cursor: "pointer", boxSizing: "border-box", outline: "none" };
                return (
                  <div className="narrow-wrap" style={{
                    display: "grid", gridTemplateColumns: "110px 1fr 1fr 1.4fr", gap: 14,
                    padding: "14px 16px", background: "#faf9f6", border: "1px solid #e6dfd8",
                    borderRadius: 12, marginBottom: 18, alignItems: "end",
                  }}>
                    <div>
                      <label style={filterLabel}>Year</label>
                      <select value={feeYear} onChange={(e) => setFeeYear(parseInt(e.target.value))} style={filterSelect}>
                        {[new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1].map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={filterLabel}>Level</label>
                      <select
                        value={pricingBand}
                        onChange={(e) => { setPricingBand(e.target.value); setActiveGrade(PRICING_BANDS[e.target.value].grades[0]); }}
                        style={filterSelect}
                      >
                        {Object.entries(PRICING_BANDS).map(([k, b]) => (
                          <option key={k} value={k}>{b.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={filterLabel}>Grade</label>
                      <select value={activeGrade} onChange={(e) => setActiveGrade(e.target.value)} style={filterSelect}>
                        {PRICING_BANDS[pricingBand].grades.map(g => (
                          <option key={g} value={g}>{GRADE_LABELS[g]}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={filterLabel}>Applies To</label>
                      <select
                        value={activeCategory}
                        onChange={(e) => {
                          if (e.target.value === '__new__') { handleAddSpecialCategory(); return; }
                          setActiveCategory(e.target.value);
                        }}
                        style={{ ...filterSelect, borderColor: activeCategory !== 'all' ? "#1A5F9C" : "#e6dfd8", color: activeCategory !== 'all' ? "#1A5F9C" : "#2a2421", fontWeight: 700 }}
                      >
                        {[{ id: 'all', name: 'All students', icon: '👥', kind: null },
                          ...feeCategories.map(c => ({ id: c.id, name: c.name, icon: CATEGORY_ICON[c.kind] || '⭐' }))
                        ].map(c => {
                          const count = (feeStructures[sheetKey(activeGrade, c.id === 'all' ? null : c.id)] || []).length;
                          return (
                            <option key={c.id} value={c.id}>
                              {c.icon} {c.name}{count > 0 ? ` (${count})` : ''}
                            </option>
                          );
                        })}
                        <option value="__new__">＋ New special structure…</option>
                      </select>
                    </div>
                  </div>
                );
              })()}

              {activeCategory !== 'all' && (
                <div style={{ marginBottom: 14, padding: "8px 14px", background: "#FDF9F0", border: "1px solid #EAD9A8", borderRadius: 10, fontSize: 12, color: "#8A6A1F" }}>
                  ⤴ Full bill for <strong>{feeCategories.find(c => c.id === activeCategory)?.name || 'this category'}</strong> — greyed rows are inherited from "All students" (click <strong>Override</strong> to price them differently); ⤴ rows override the shared price.
                </div>
              )}

              {/* Add Fee Item Form */}
              <div style={{
                background: "#f5f2eb", border: "1px solid #C4E1FA", borderRadius: 14, padding: "18px 20px", display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 20,
              }}>
                <div style={{ flex: 2, minWidth: 200 }}>
                  <label style={{ ...labelStyle, color: "#2a2421" }}>Select Votehead</label>
                  <select
                    value={newFeeItem.voteheadId}
                    onChange={(e) => setNewFeeItem({ ...newFeeItem, voteheadId: e.target.value })}
                    style={{ ...inputStyle, borderColor: "#C4E1FA" }}
                  >
                    <option value="">-- Choose Votehead --</option>
                    {voteheads.filter(vh => vh.is_active !== false).map(vh => (
                      <option key={vh.id} value={vh.id}>
                        {vh.code} - {vh.description}{vh.applies_to && vh.applies_to !== 'all' ? ` (${APPLIES_TO_LABEL[vh.applies_to]})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ width: 110 }}>
                  <label style={{ ...labelStyle, color: "#2a2421" }}>Term 1 (KES)</label>
                  <input type="number" placeholder="0" value={newFeeItem.t1} onChange={(e) => setNewFeeItem({ ...newFeeItem, t1: e.target.value })} style={{ ...inputStyle, borderColor: "#C4E1FA" }} />
                </div>
                <div style={{ width: 110 }}>
                  <label style={{ ...labelStyle, color: "#2a2421" }}>Term 2 (KES)</label>
                  <input type="number" placeholder="0" value={newFeeItem.t2} onChange={(e) => setNewFeeItem({ ...newFeeItem, t2: e.target.value })} style={{ ...inputStyle, borderColor: "#C4E1FA" }} />
                </div>
                <div style={{ width: 110 }}>
                  <label style={{ ...labelStyle, color: "#2a2421" }}>Term 3 (KES)</label>
                  <input type="number" placeholder="0" value={newFeeItem.t3} onChange={(e) => setNewFeeItem({ ...newFeeItem, t3: e.target.value })} style={{ ...inputStyle, borderColor: "#C4E1FA" }} />
                </div>
                <LoadButton
                  load={feeSheetLoad}
                  onClick={handleAddFeeItem}
                  style={{
                    padding: "11px 20px", background: "#2a2421", color: "#fff", border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer", fontSize: 13, transition: "background 0.2s"
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = "#134a7a"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "#2a2421"}
                >+ Add</LoadButton>
              </div>

              {/* Fee Structure Table */}
              {feeSheetLoad.status !== 'ready' && <LoadNotice load={feeSheetLoad} />}
              <div hidden={feeSheetLoad.status !== 'ready'} style={{ borderRadius: 12, border: "1px solid #e6dfd8", overflow: "hidden" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                  <thead style={{ background: "#f5f2eb", borderBottom: "2px solid #e6dfd8" }}>
                    <tr>
                      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: 700, color: "#8a8fa8", fontSize: 12, width: 40 }}>#</th>
                      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: 700, color: "#8a8fa8", fontSize: 12 }}>Votehead</th>
                      <th style={{ padding: "12px 16px", textAlign: "right", fontWeight: 700, color: "#8a8fa8", fontSize: 12, width: 120 }}>Term 1</th>
                      <th style={{ padding: "12px 16px", textAlign: "right", fontWeight: 700, color: "#8a8fa8", fontSize: 12, width: 120 }}>Term 2</th>
                      <th style={{ padding: "12px 16px", textAlign: "right", fontWeight: 700, color: "#8a8fa8", fontSize: 12, width: 120 }}>Term 3</th>
                      <th style={{ padding: "12px 16px", textAlign: "right", fontWeight: 800, color: "#2a2421", fontSize: 12, width: 130, background: "#f0f4f8" }}>Total (KES)</th>
                      <th style={{ padding: "12px 16px", textAlign: "center", width: 110 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {displaySheet.length === 0 ? (
                      <tr><td colSpan="7" style={{ textAlign: "center", padding: "30px", color: "#8a8fa8", fontSize: 13 }}>
                        {activeCategory === 'all'
                          ? `No charges priced for ${GRADE_LABELS[activeGrade]} yet — add the first one above.`
                          : `Nothing billed for this category in ${GRADE_LABELS[activeGrade]} yet — price the "All students" sheet or add charges above.`}
                      </td></tr>
                    ) : (
                      displaySheet.map((item, idx) => {
                        const vh = voteheads.find(v => v.id === item.voteheadId);
                        const inherited = item.source === 'shared';
                        const isEditingRow = editingFeeItemId === item.id;
                        const rowTotal = isEditingRow
                          ? (parseFloat(feeItemEdit.t1) || 0) + (parseFloat(feeItemEdit.t2) || 0) + (parseFloat(feeItemEdit.t3) || 0)
                          : item.t1 + item.t2 + item.t3;
                        const overridesShared = activeCategory !== 'all' && sharedSheet.some(sItem => sItem.voteheadId === item.voteheadId);
                        const termCellStyle = { padding: "12px 16px", textAlign: "right", fontWeight: 600, color: "#8a8fa8", fontFamily: "monospace", fontSize: 13 };
                        const editInputStyle = { width: 90, padding: "7px 8px", borderRadius: 6, border: "1.5px solid #1A5F9C", fontSize: 13, textAlign: "right", fontFamily: "monospace", outline: "none", boxSizing: "border-box" };
                        return (
                          <tr key={`${item.id}-${item.source || 'own'}`} style={{ borderBottom: "1px solid #e6dfd8", background: inherited ? "#fbfaf7" : (idx % 2 === 0 ? "#fff" : "#f5f2eb"), opacity: inherited ? 0.75 : 1 }}>
                            <td style={{ padding: "12px 16px", color: "#8a8fa8", fontWeight: 600, fontSize: 12 }}>{idx + 1}</td>
                            <td style={{ padding: "12px 16px" }}>
                              {vh ? (
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                  <span style={{ fontWeight: 700, color: inherited ? "#8a8fa8" : "#2a2421", fontSize: 12 }}>{vh.code}</span>
                                  <span style={{ fontWeight: 600, color: inherited ? "#8a8fa8" : "#2a2421" }}>{vh.description}</span>
                                  {inherited && (
                                    <span title='Priced on the "All students" sheet — this category inherits it as-is' style={{ padding: "1px 8px", borderRadius: 999, fontSize: 10, fontWeight: 700, background: "#EEF1F4", color: "#8a8fa8" }}>
                                      inherited
                                    </span>
                                  )}
                                  {!inherited && overridesShared && (
                                    <span
                                      title={'Overrides the "All students" price for this category'}
                                      style={{ color: "#8A6A1F", fontSize: 13, fontWeight: 800, cursor: "help", lineHeight: 1 }}
                                    >⤴</span>
                                  )}
                                  {vh.applies_to && vh.applies_to !== 'all' && (
                                    <span title={APPLIES_TO_LABEL[vh.applies_to]} style={{
                                      padding: "2px 8px", borderRadius: 999, fontSize: 10.5, fontWeight: 700,
                                      background: vh.applies_to === 'boarders' ? "#EAF2FA" : "#FEF6E7",
                                      color: vh.applies_to === 'boarders' ? "#1A5F9C" : "#8A6A1F",
                                    }}>
                                      {vh.applies_to === 'boarders' ? '🛏 Boarders' : '☀ Day'}
                                    </span>
                                  )}
                                  {vh.is_active === false && (
                                    <span style={{ padding: "2px 8px", borderRadius: 999, fontSize: 10.5, fontWeight: 700, background: "#F5F6F8", color: "#8A8FA8" }}>
                                      Archived — not billing
                                    </span>
                                  )}
                                </div>
                              ) : <span style={{ color: "red" }}>Warning: Deleted Votehead</span>}
                            </td>
                            {isEditingRow ? (
                              <>
                                <td style={{ padding: "8px 16px", textAlign: "right" }}>
                                  <input type="number" value={feeItemEdit.t1} autoFocus
                                    onChange={(e) => setFeeItemEdit({ ...feeItemEdit, t1: e.target.value })}
                                    onKeyDown={(e) => { if (e.key === "Enter") saveFeeItemEdit(); if (e.key === "Escape") setEditingFeeItemId(null); }}
                                    style={editInputStyle} />
                                </td>
                                <td style={{ padding: "8px 16px", textAlign: "right" }}>
                                  <input type="number" value={feeItemEdit.t2}
                                    onChange={(e) => setFeeItemEdit({ ...feeItemEdit, t2: e.target.value })}
                                    onKeyDown={(e) => { if (e.key === "Enter") saveFeeItemEdit(); if (e.key === "Escape") setEditingFeeItemId(null); }}
                                    style={editInputStyle} />
                                </td>
                                <td style={{ padding: "8px 16px", textAlign: "right" }}>
                                  <input type="number" value={feeItemEdit.t3}
                                    onChange={(e) => setFeeItemEdit({ ...feeItemEdit, t3: e.target.value })}
                                    onKeyDown={(e) => { if (e.key === "Enter") saveFeeItemEdit(); if (e.key === "Escape") setEditingFeeItemId(null); }}
                                    style={editInputStyle} />
                                </td>
                              </>
                            ) : (
                              <>
                                <td style={termCellStyle}>{item.t1.toLocaleString()}</td>
                                <td style={termCellStyle}>{item.t2.toLocaleString()}</td>
                                <td style={termCellStyle}>{item.t3.toLocaleString()}</td>
                              </>
                            )}
                            <td style={{ padding: "12px 16px", textAlign: "right", fontWeight: 800, color: inherited ? "#8a8fa8" : "#D4AF37", background: "#f0f4f8", fontFamily: "monospace", fontSize: 13.5 }}>{rowTotal.toLocaleString()}</td>
                            <td style={{ padding: "12px 16px", textAlign: "center", whiteSpace: "nowrap" }}>
                              {inherited ? (
                                <button onClick={() => overrideInheritedRow(item)}
                                  title="Price this votehead differently for this category"
                                  style={{ padding: "5px 12px", background: "#fff", border: "1px solid #8A6A1F", borderRadius: 6, fontSize: 11, color: "#8A6A1F", fontWeight: 700, cursor: "pointer" }}>
                                  Override
                                </button>
                              ) : isEditingRow ? (
                                <>
                                  <button onClick={saveFeeItemEdit} title="Save amounts"
                                    style={{ padding: "5px 12px", background: "#1B6B3A", border: "none", borderRadius: 6, fontSize: 11.5, color: "#fff", fontWeight: 700, cursor: "pointer", marginRight: 6 }}>Save</button>
                                  <button onClick={() => setEditingFeeItemId(null)} title="Discard changes"
                                    style={{ padding: "5px 10px", background: "#fff", border: "1px solid #e6dfd8", borderRadius: 6, fontSize: 11.5, color: "#8a8fa8", fontWeight: 700, cursor: "pointer" }}>Cancel</button>
                                </>
                              ) : (
                                <>
                                  <button onClick={() => startEditFeeItem(item)} title="Edit amounts"
                                    style={{ background: "none", border: "none", cursor: "pointer", fontSize: 14, marginRight: 8, opacity: 0.7 }}>✏️</button>
                                  <button onClick={() => removeFeeItem(item.id)} title="Remove from this sheet"
                                    style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15, color: "#c0392b", opacity: 0.7 }}>🗑️</button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {/* Effective bill totals: for "All students" that's this sheet;
                      for a category it's the MERGED sheet (shared + overrides). */}
                  {effectiveSheet.length > 0 && (() => {
                     const totalT1 = effectiveSheet.reduce((sum, item) => sum + item.t1, 0);
                     const totalT2 = effectiveSheet.reduce((sum, item) => sum + item.t2, 0);
                     const totalT3 = effectiveSheet.reduce((sum, item) => sum + item.t3, 0);
                     const grandTotal = totalT1 + totalT2 + totalT3;
                     const label = activeCategory === 'all'
                       ? 'GRAND TOTALS:'
                       : `${(feeCategories.find(c => c.id === activeCategory)?.name || 'CATEGORY').toUpperCase()} PAYS (incl. inherited):`;
                     return (
                       <tfoot style={{ background: "#2a2421" }}>
                         <tr>
                           <td colSpan="2" style={{ padding: "14px 16px", textAlign: "right", fontWeight: 800, color: "#fff", fontSize: 13, letterSpacing: "1px" }}>{label}</td>
                           <td style={{ padding: "14px 16px", textAlign: "right", fontWeight: 700, color: "#C4E1FA", fontFamily: "monospace", fontSize: 13.5 }}>{totalT1.toLocaleString()}</td>
                           <td style={{ padding: "14px 16px", textAlign: "right", fontWeight: 700, color: "#C4E1FA", fontFamily: "monospace", fontSize: 13.5 }}>{totalT2.toLocaleString()}</td>
                           <td style={{ padding: "14px 16px", textAlign: "right", fontWeight: 700, color: "#C4E1FA", fontFamily: "monospace", fontSize: 13.5 }}>{totalT3.toLocaleString()}</td>
                           <td style={{ padding: "14px 16px", textAlign: "right", fontWeight: 800, color: "#4ADE80", background: "rgba(0,0,0,0.2)", fontFamily: "monospace", fontSize: 15 }}>{grandTotal.toLocaleString()}</td>
                           <td></td>
                         </tr>
                       </tfoot>
                     );
                  })()}
                </table>
              </div>
            </section>
            )}

            {/* Copy Fee Structure modal */}
            {showCopyStructure && (
              <div style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", background: "rgba(42, 36, 33, 0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2000 }}>
                <div style={{ background: "#fff", width: "90%", maxWidth: 480, borderRadius: 16, boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.15)", overflow: "hidden" }}>
                  <div style={{ padding: "20px 24px", borderBottom: "1px solid #E8EAF0", background: "#f5f2eb" }}>
                    <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#2a2421" }}>📋 Copy Fee Structure</h3>
                    <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "#8a8fa8", lineHeight: 1.5 }}>
                      Copy the <strong>{GRADE_LABELS[activeGrade]}</strong> fee structure ({sourceStructureRows.length} item{sourceStructureRows.length === 1 ? "" : "s"}, all categories, year {feeYear}) to the classes you select below.
                    </p>
                  </div>
                  <div style={{ padding: "20px 24px", maxHeight: 320, overflowY: "auto" }}>
                    {Object.entries(PRICING_BANDS).map(([bandKey, band]) => {
                      const options = band.grades.filter(g => g !== activeGrade);
                      if (!options.length) return null;
                      return (
                        <div key={bandKey} style={{ marginBottom: 14 }}>
                          <div style={{ fontSize: 10.5, fontWeight: 800, color: "#8a8fa8", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>{band.label}</div>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                            {options.map(g => (
                              <label key={g} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 8, border: "1px solid #e6dfd8", cursor: "pointer", background: copyTargets.includes(g) ? "#FEF6E7" : "#fff" }}>
                                <input type="checkbox" checked={copyTargets.includes(g)} onChange={() => toggleCopyTarget(g)} style={{ width: 15, height: 15, accentColor: "#B45309", cursor: "pointer" }} />
                                <span style={{ fontSize: 13, fontWeight: 600, color: "#2a2421" }}>{GRADE_LABELS[g]}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ padding: "16px 24px", borderTop: "1px solid #E8EAF0", display: "flex", justifyContent: "flex-end", gap: 10 }}>
                    <button
                      onClick={() => { setShowCopyStructure(false); setCopyTargets([]); }}
                      style={{ padding: "10px 18px", background: "#fff", color: "#4A4A6A", border: "1px solid #e6dfd8", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                    >Cancel</button>
                    <button
                      onClick={handleCopyStructure}
                      disabled={!copyTargets.length || isCopyingStructure}
                      style={{
                        padding: "10px 22px", borderRadius: 8, fontSize: 13, fontWeight: 700, border: "none",
                        background: (!copyTargets.length || isCopyingStructure) ? "#8a8fa8" : "#1B6B3A", color: "#fff",
                        cursor: (!copyTargets.length || isCopyingStructure) ? "not-allowed" : "pointer",
                      }}
                    >{isCopyingStructure ? "⌛ Copying…" : `📋 Copy to ${copyTargets.length || 0} class${copyTargets.length === 1 ? "" : "es"}`}</button>
                  </div>
                </div>
              </div>
            )}
          </div>
    </div>
  );
};

export default FeeStructure;
