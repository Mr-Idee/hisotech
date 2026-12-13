import { useEffect, useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import { notifyUser } from '../lib/notifications';
import { formatNgn } from '../lib/solar';
import type { CatalogItem, EstimatorSettings, PlatformSettings } from '../lib/types';

interface WorkspaceSettingsProps {
  catalog: CatalogItem[];
  settings: PlatformSettings;
  onSaved: (settings: PlatformSettings) => void;
  onOpenDocument: (type: 'quote' | 'invoice', id: string) => void;
  onOpenStore: () => void;
}

export function WorkspaceSettings({ catalog, settings, onSaved, onOpenDocument, onOpenStore }: WorkspaceSettingsProps) {
  const [form, setForm] = useState<PlatformSettings>(settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => setForm(settings), [settings]);

  const equipmentCategories = useMemo(
    () => [...new Set(catalog.filter((item) => item.itemType === 'equipment').map((item) => item.category))].sort(),
    [catalog]
  );
  const accessories = useMemo(() => catalog.filter(
    (item) => item.itemType === 'equipment'
      && ![
        form.estimator.inverterCategory,
        form.estimator.batteryCategory,
        form.estimator.panelCategory,
      ].includes(item.category)
  ), [catalog, form.estimator]);
  const services = useMemo(() => catalog.filter((item) => item.itemType === 'service'), [catalog]);
  const parallelInverters = useMemo(
    () => catalog.filter((item) =>
      item.itemType === 'equipment'
      && item.category === form.estimator.inverterCategory
      && (item.capacityKw ?? 0) > 0
    ),
    [catalog, form.estimator.inverterCategory]
  );
  const storeSections = useMemo(() => {
    const equipment = catalog.filter((item) => item.itemType === 'equipment');
    const matches = (term: string) => equipment.filter((item) => item.category.toLowerCase().includes(term));
    return [
      { title: 'Inverters', items: matches('inverter') },
      { title: 'Batteries', items: matches('batter') },
      { title: 'Flood lights', items: matches('flood') },
      { title: 'Street lights', items: matches('street') },
      { title: 'Accessories', items: matches('accessor') },
    ];
  }, [catalog]);

  function updateBank(field: keyof PlatformSettings['bankDetails'], value: string) {
    setForm((current) => ({ ...current, bankDetails: { ...current.bankDetails, [field]: value } }));
    setSaved(false);
  }

  function updateEstimator(update: Partial<EstimatorSettings>) {
    setForm((current) => ({
      ...current,
      estimator: { ...current.estimator, ...update },
    }));
    setSaved(false);
  }

  function toggleSku(field: 'accessorySkus' | 'installationSkus' | 'logisticsSkus' | 'parallelInverterSkus', sku: string) {
    const selected = form.estimator[field];
    updateEstimator({
      [field]: selected.includes(sku) ? selected.filter((item) => item !== sku) : [...selected, sku],
    });
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const response = await api.savePlatformSettings(form);
      setForm(response.settings);
      onSaved(response.settings);
      setSaved(true);
      notifyUser('Platform settings saved.');
    } catch (saveError) {
      setError((saveError as Error).message);
      notifyUser((saveError as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#081E3E] focus:outline-none dark:border-slate-700 dark:bg-[#061327] dark:text-slate-100';
  const cardClass = 'rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B1D39] sm:p-6';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <header>
        <p className="text-xs font-semibold tracking-wider text-[#D61F26]">WORKSPACE CONFIGURATION</p>
        <h1 className="mt-1 text-2xl font-bold text-[#081E3E] dark:text-white">Platform Settings</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          Configure the receiving account shown on new invoices and choose the Store categories and services used by the load estimator.
        </p>
      </header>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</p>}
      {saved && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">Settings saved.</p>}

      <section className={cardClass} aria-labelledby="invoice-bank-title">
        <h2 id="invoice-bank-title" className="text-lg font-bold text-[#081E3E] dark:text-white">Invoice bank account</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">This global account is copied to each invoice when it is issued. Previously issued invoices do not change.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Bank name
            <input maxLength={120} value={form.bankDetails.bankName} onChange={(event) => updateBank('bankName', event.target.value)} className={inputClass} />
          </label>
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Account name
            <input maxLength={120} value={form.bankDetails.accountName} onChange={(event) => updateBank('accountName', event.target.value)} className={inputClass} />
          </label>
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Account number
            <input maxLength={50} value={form.bankDetails.accountNumber} onChange={(event) => updateBank('accountNumber', event.target.value)} className={inputClass} />
          </label>
        </div>
        {Object.values(form.bankDetails).some(Boolean) && Object.values(form.bankDetails).some((value) => !value) && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">Complete all three fields, or clear them all to hide bank details on new invoices.</p>
        )}
      </section>

      <section className={cardClass} aria-labelledby="estimator-rules-title">
        <h2 id="estimator-rules-title" className="text-lg font-bold text-[#081E3E] dark:text-white">Load estimator equipment matching</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          The estimator sizes the system from the customer’s appliance demand, then selects the smallest suitable inverter, capacity-matched batteries, and panel wattage from the chosen Store categories and grade.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {([
            ['inverterCategory', 'Inverter category', 'capacityKw is kW'],
            ['batteryCategory', 'Battery category', 'capacityKw is stored as kWh'],
            ['panelCategory', 'Solar array category', 'watts is panel output'],
          ] as const).map(([field, label, unitNote]) => (
            <label key={field} className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {label}
              <select
                required
                value={form.estimator[field]}
                onChange={(event) => {
                  if (field === 'inverterCategory') {
                    updateEstimator({ inverterCategory: event.target.value, parallelInverterSkus: [] });
                  } else {
                    updateEstimator({ [field]: event.target.value });
                  }
                }}
                className={inputClass}
              >
                {!equipmentCategories.includes(form.estimator[field]) && <option value={form.estimator[field]}>{form.estimator[field]}</option>}
                {equipmentCategories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
              <span className="mt-1 block font-normal text-slate-500 dark:text-slate-400">{unitNote}</span>
            </label>
          ))}
        </div>
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:bg-[#061327] dark:text-slate-300">
          Set equipment types, capacities, grades, and prices in Store Items &amp; Prices. Battery capacity is in kWh, inverter capacity is in kW, and solar panels use their watt rating. Only inverter models explicitly approved below may be combined to meet a larger load.
        </p>
        <div className="mt-5 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
          <h3 className="text-sm font-bold text-[#081E3E] dark:text-white">Parallel-compatible inverter models</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Select only models confirmed by their manufacturer to support parallel operation. Unselected models are sized as single units.
          </p>
          {parallelInverters.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Add capacity-rated inverter models to the selected Store category first.</p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {parallelInverters.map((item) => (
                <label key={`parallel-${item.sku}`} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 text-xs hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-500">
                  <input
                    type="checkbox"
                    checked={form.estimator.parallelInverterSkus.includes(item.sku)}
                    onChange={() => toggleSku('parallelInverterSkus', item.sku)}
                    className="mt-0.5 accent-[#D61F26]"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-800 dark:text-slate-100">{item.name}</span>
                    <span className="mt-0.5 block text-slate-500 dark:text-slate-400">
                      {item.capacityKw} kW · {item.sku} · {formatNgn(item.priceNgn)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className={cardClass} aria-labelledby="store-categories-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="store-categories-title" className="text-lg font-bold text-[#081E3E] dark:text-white">Store item categories</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Review the listed Store items and open the Store editor to update their names, pricing, or details.</p>
          </div>
          <button type="button" onClick={onOpenStore} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:border-[#D61F26] dark:border-slate-700">
            Edit Store items <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {storeSections.map((section) => (
            <div key={section.title} className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
              <h3 className="font-bold text-[#081E3E] dark:text-white">{section.title}</h3>
              {section.items.length ? (
                <ul className="mt-2 space-y-2">
                  {section.items.map((item) => (
                    <li key={item.sku} className="border-t border-slate-100 pt-2 text-xs dark:border-slate-800">
                      <span className="block font-semibold">{item.name}</span>
                      <span className="text-slate-500 dark:text-slate-400">{item.category} · {item.sku} · {item.priceTbd ? 'Price on request' : formatNgn(item.priceNgn)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No {section.title.toLowerCase()} currently listed in the Store.</p>
              )}
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        {([
          ['accessorySkus', 'Accessories', accessories],
          ['installationSkus', 'Installation & commissioning', services],
          ['logisticsSkus', 'Logistics & delivery', services],
        ] as const).map(([field, title, choices]) => (
          <section key={field} className={cardClass} aria-labelledby={`${field}-title`}>
            <h2 id={`${field}-title`} className="text-base font-bold text-[#081E3E] dark:text-white">{title}</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Selected Store items are included as fixed charges per estimate.</p>
            {choices.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">Add matching items to the Store first.</p>
            ) : (
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                {choices.map((item) => (
                  <label key={`${field}-${item.sku}`} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-2.5 text-xs hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-500">
                    <input
                      type="checkbox"
                      checked={form.estimator[field].includes(item.sku)}
                      onChange={() => toggleSku(field, item.sku)}
                      className="mt-0.5 accent-[#D61F26]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-800 dark:text-slate-100">{item.name}</span>
                      <span className="mt-0.5 block text-slate-500 dark:text-slate-400">{item.sku} · {item.category}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      <section className={`${cardClass} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h2 className="font-bold text-[#081E3E] dark:text-white">Document examples</h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Preview the sample quotation and invoice layout with warranty and service-life notes.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onOpenDocument('quote', 'sample-quote')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-[#D61F26] dark:border-slate-700 dark:text-slate-200">Sample quotation</button>
          <button type="button" onClick={() => onOpenDocument('invoice', 'sample-invoice')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-[#D61F26] dark:border-slate-700 dark:text-slate-200">Sample invoice</button>
        </div>
      </section>

      <div className="flex justify-end">
        <button type="submit" disabled={busy} className="rounded-lg bg-[#D61F26] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B0171D] disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
