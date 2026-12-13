import { formInput, emptyForm, emptyLine, type Draft, type FormValues } from '../draft'
import { AnimatePresence, motion } from 'motion/react'
import countryToCurrency from 'country-to-currency'
import { toast } from 'sonner'
import { useHydrated } from '@tanstack/react-router'
import { z } from 'zod'
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { TRPCClientError } from '@trpc/client'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import Select, { type ClassNamesConfig } from 'react-select'
import { calculatePricing, previewLineTotal, pricingSchema, requestSchema, parseDiscount } from '../pricing'
import CheckCircle from '../icons/check-circle.svg?react'
import ArrowUpRight from '../icons/arrow-up-right.svg?react'
import TrashIcon from '../icons/trash.svg?react'
import { ExpandingRow } from './ExpandingRow'
import { useExpansion } from './useExpansion'
import { Button } from './Button'
import type { trpc } from '../trpc'

type Job = Awaited<ReturnType<typeof trpc.offerJob.query>>

type Props = {
  initial?: Draft | null
  onEdit?: (draft: Draft) => void
  saveStatus?: string
  initialJob?: Job
  uploadOffer?: (pdf: string, filename: string) => Promise<Job>
  getJob?: () => Promise<Job>
  intakeEnabled?: boolean
  suggestGroup?: (items: string) => Promise<{ commodityGroupId: number | null }>
  currencies: string[]
  groups: { id: number; name: string; category: string }[]
  onSubmit: (input: z.output<typeof requestSchema>) => Promise<{ id: string }>
}

const offerStar = (
  <svg aria-hidden="true" viewBox="0 0 32 32" className="row-span-2 size-7 shrink-0 fill-violet-600 sm:size-8">
    <path d="M16 0c1.7 12.5 3.5 14.3 16 16-12.5 1.7-14.3 3.5-16 16C14.3 19.5 12.5 17.7 0 16 12.5 14.3 14.3 12.5 16 0Z" />
  </svg>
)

const field = 'block min-h-14 w-full min-w-0 rounded-xl border border-muted bg-white px-3 font-normal focus:border-ink focus:ring-1 focus:ring-ink focus:outline-none'
const numberField = field + ' text-right tabular-nums'
const decimalField = {
  type: 'text', inputMode: 'decimal', required: true, placeholder: ' ', className: numberField,
  pattern: '[0-9]*[.,]?[0-9]+', title: 'Enter a number using a comma or period for decimals.',
} as const
const requiredText = { required: true, pattern: '.*\\S.*', title: 'Enter a value other than spaces.' }

function decimal(text: string) {
  const value = text.trim()
  return /^[0-9]*[.,]?[0-9]+$/.test(value) ? Number(value.replace(',', '.')) : NaN
}

const pricingKeys = ['currency', 'taxRate', 'pricesIncludeTax', 'discount', 'orderLines'] as const
type PricingValues = Pick<FormValues, typeof pricingKeys[number]>

function parsePricing({ currency, taxRate, pricesIncludeTax, discount, orderLines }: PricingValues) {
  const orderDiscount = discount.trim() ? parseDiscount(discount) : undefined
  return {
    currency, taxRate: decimal(taxRate), pricesIncludeTax,
    discount: orderDiscount?.value === 0 ? undefined : orderDiscount,
    orderLines: orderLines.map(({ description, unit, quantity, unitPrice, discountEnabled, discount }) => ({
      description, unit, quantity: decimal(quantity), unitPrice: decimal(unitPrice),
      discount: discountEnabled ? parseDiscount(discount) : undefined,
    })),
  }
}

const formSchema = formInput.transform<z.input<typeof requestSchema>>(values => ({
  ...values, ...parsePricing(values), commodityGroupId: Number(values.commodityGroupId),
})).pipe(requestSchema)

function preview(values: PricingValues, quotedTotal?: number) {
  const input = { ...parsePricing(values), quotedTotal }
  // Missing descriptions and units shouldn't prevent a price preview.
  const orderLines = input.orderLines.map(line => ({ ...line, description: 'Item', unit: 'unit' }))
  const parsed = pricingSchema.safeParse({ ...input, orderLines })
  const discountErrors: Record<string, string> = {}
  for (const issue of parsed.error?.issues ?? []) {
    if (!issue.path.includes('discount')) continue
    const index = Number(issue.path[1])
    const item = issue.path[0] === 'orderLines'
    const name = item ? `orderLines.${index}.discount` : 'discount'
    const text = item ? values.orderLines[index].discount : values.discount
    discountErrors[name] = !text.trim() ? 'Required'
      : issue.code === 'custom' ? issue.message
      : issue.code === 'too_big' && text.trim().endsWith('%')
        ? 'Enter a percentage up to 100%.'
        : 'Enter a positive amount or percentage with up to two decimal places.'
  }
  const amounts = parsed.success ? calculatePricing(parsed.data) : undefined
  const orderError = parsed.error?.issues.find(issue => issue.path.length === 1 && issue.path[0] === 'orderLines')
  return { discountErrors, orderError: orderError?.message, amounts, lineTotals: amounts?.lineTotals ?? orderLines.map(previewLineTotal) }
}

function currencyOptions(currencies: string[], languages: readonly string[]) {
  const preferred = new Set<string>()
  const byRegion: Record<string, string> = countryToCurrency
  for (const language of languages) {
    try {
      const region = new Intl.Locale(language).maximize().region
      const code = region && byRegion[region]
      if (code && currencies.includes(code)) preferred.add(code)
    } catch {
      // Ignore malformed locale tags without losing the remaining preferences.
    }
  }
  return [...new Set([...preferred, ...currencies])].map(code => ({ value: code, label: code }))
}

type Option = { label: string; value: string }
const selectClasses: ClassNamesConfig<Option, false> = {
  control: ({ isFocused }) => `select-control min-h-14! rounded-xl border border-muted bg-white px-3 ${isFocused ? 'ring-1 ring-ink border-ink' : ''}`,
  placeholder: () => 'group-placeholder text-muted',
  menu: () => 'my-1 animate-dropdown overflow-hidden rounded-xl border border-line bg-white wrap-anywhere',
  option: ({ isSelected, isFocused }) =>
    `min-h-11 cursor-pointer! px-3 py-2.5 ${isSelected ? 'bg-ink text-white' : isFocused ? 'bg-surface' : ''}`,
  groupHeading: () => 'bg-surface px-3 py-2 font-semibold text-muted',
  noOptionsMessage: () => 'px-3 py-3 text-muted',
}

function itemDescriptions(lines: FormValues['orderLines']) {
  return lines.map(line => line.description.trim()).filter(Boolean).join('\n')
}

function offerDraft(job: Job | undefined): Draft | undefined {
  const draft = job?.result
  if (!draft) return
  return {
    handledJob: job.id,
    quote: { filename: job.filename, currency: draft.currency, quotedTotal: draft.quotedTotal },
    values: {
      title: draft.title?.slice(0, 100) ?? '', vendorName: draft.vendorName ?? '',
      vendorVatId: draft.vendorVatId ?? '', commodityGroupId: String(draft.commodityGroupId ?? ''),
      currency: draft.currency ?? '', taxRate: String(draft.taxRate ?? ''),
      pricesIncludeTax: draft.pricesIncludeTax ?? false, discount: draft.discount ?? '', notes: '',
      orderLines: draft.orderLines.length ? draft.orderLines.map(line => ({
        description: line.description ?? '', unit: line.unit ?? '', quantity: String(line.quantity ?? ''),
        unitPrice: String(line.unitPrice ?? ''), discountEnabled: !!line.discount, discount: line.discount ?? '',
      })) : [{ ...emptyLine, quantity: '' }],
    },
  }
}

export function RequestForm({ groups, currencies, onSubmit, initial, initialJob, uploadOffer, getJob, onEdit, saveStatus, intakeEnabled, suggestGroup }: Props) {
  const [startingDraft] = useState(() => initial ?? offerDraft(initialJob))
  const footer = useRef<HTMLDivElement>(null)
  const { control, register, handleSubmit, setError, clearErrors, setValue, setFocus, reset, getValues,
    formState: { errors, isDirty, isSubmitted, isSubmitting: pending },
  } = useForm<FormValues, unknown, z.output<typeof requestSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: startingDraft?.values ?? emptyForm,
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'orderLines' })
  useWatch({ control })
  const values = getValues()
  const { currency, taxRate, pricesIncludeTax, discount, orderLines } = values
  const fileInput = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [job, setJob] = useState(initialJob)
  const [handledJob, setHandledJob] = useState(startingDraft?.handledJob)
  const processing = job?.status === 'processing' || job?.status === 'queued'
  const [dragging, setDragging] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const [quote, setQuote] = useState(startingDraft?.quote)
  const suggestion = useMemo(() => job?.id !== handledJob ? offerDraft(job) : undefined, [job, handledJob])
  const [filename, setFilename] = useState('')
  const displayName = uploading || pdfError ? filename : job?.id === handledJob ? quote?.filename : job?.filename
  const [classifying, setClassifying] = useState(false)
  const canUpload = !classifying && !pending && !uploading && !processing && !suggestion
  const phase = dragging ? 'drag' : uploading ? 'upload' : processing ? 'analysis' : suggestion ? 'ready' : quote ? 'applied' : 'idle'
  const pricing = preview({ currency, taxRate, pricesIncludeTax, discount, orderLines }, quote?.quotedTotal ?? undefined)
  const [reviewed, setReviewed] = useState(false)
  const groupOptions = useMemo(() => groups.map(group => ({
    label: group.name, value: String(group.id), category: group.category,
  })), [groups])
  const sections = useMemo(() => Array.from(new Set(groups.map(group => group.category)), label => ({
    label, options: groupOptions.filter(option => option.category === label),
  })), [groups, groupOptions])
  const selectedGroup = groupOptions.find(option => option.value === values.commodityGroupId)

  const items = itemDescriptions(orderLines)
  async function classifyItems() {
    if (!suggestGroup || !items || classifying) return
    const previous = getValues('commodityGroupId')
    setClassifying(true)
    try {
      const { commodityGroupId } = await suggestGroup(items)
      if (items !== itemDescriptions(getValues('orderLines')) || previous !== getValues('commodityGroupId')) {
        toast('Items or group changed. Try again for the current items.')
        return
      }
      const group = groups.find(group => group.id === commodityGroupId)
      if (!group) {
        toast('No clear match. Add more detail or choose a group manually.')
        return
      }
      setValue('commodityGroupId', String(group.id), { shouldDirty: true, shouldValidate: isSubmitted })
      toast('Suggested group: ' + group.name)
    } catch {
      toast('Could not suggest a group. Try again or choose one manually.')
    } finally {
      setClassifying(false)
    }
  }

  const snapshot = JSON.stringify({ values, quote, handledJob })
  // A job completed while the draft was closed still needs its first autosave.
  const last = useRef(!initial && startingDraft ? '' : snapshot)
  useEffect(() => {
    if (onEdit && snapshot !== last.current) {
      last.current = snapshot
      onEdit(JSON.parse(snapshot))
    }
  }, [snapshot, onEdit])

  function applyOffer(draft: Draft) {
    reset({ ...draft.values, notes: getValues('notes') })
    setHandledJob(draft.handledJob)
    setQuote(draft.quote)
    setReviewed(false)
  }

  function receiveJob(updated: Job) {
    setJob(updated)
    if (initial || isDirty || quote) return
    const draft = offerDraft(updated)
    if (draft) applyOffer(draft)
  }

  const receivePolledJob = useEffectEvent(receiveJob)

  useEffect(() => {
    if (!processing || !getJob) return
    let cancelled = false
    const timer = setInterval(async () => {
      try {
        const updated = await getJob()
        if (!cancelled) {
          receivePolledJob(updated)
          setPdfError('')
        }
      } catch {
        if (!cancelled) setPdfError('Cannot check the analysis yet. Retrying…')
      }
    }, 2000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [processing, getJob])

  async function importPdf(files: FileList) {
    if (!uploadOffer || !canUpload) return
    if (files.length !== 1) {
      setPdfError('Choose one PDF at a time.')
      return
    }
    const file = files[0]
    if (file.type !== 'application/pdf' || file.size > 5 * 1024 * 1024 || !file.size) {
      setPdfError('Choose a PDF up to 5 MB.')
      return
    }
    setFilename(file.name)
    setUploading(true)
    setPdfError('')
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1])
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      receiveJob(await uploadOffer(data, file.name))
    } catch {
      setPdfError('Upload failed. Check your connection and choose a PDF with selectable text and up to 10 pages.')
    } finally {
      setUploading(false)
    }
  }

  const hydrated = useHydrated()
  const options = useMemo(() => currencyOptions(currencies, hydrated ? navigator.languages : []), [currencies, hydrated])
  const money = currency && new Intl.NumberFormat(hydrated ? undefined : 'en-US', { style: 'currency', currency })
  const format = (value?: string) => value === undefined ? '—' : money ? money.format(Number(value)) : value

  const selectProps = {
    classNames: selectClasses, unstyled: true, isDisabled: pending || uploading,
    menuPlacement: 'auto' as const, maxMenuHeight: 264,
  }

  const expansion = useExpansion()
  function validationMessage(message?: string, id?: string, spacing = 'pt-2') {
    return (
      <AnimatePresence initial={false}>
        {message && (
          <motion.small {...expansion} id={id} role="alert" className="block overflow-hidden text-base text-red-700">
            <span className={`block ${spacing}`}>{message}</span>
          </motion.small>
        )}
      </AnimatePresence>
    )
  }

  function unitField(index: number) {
    const name = `orderLines.${index}.unit` as const
    const unit = orderLines[index]?.unit ?? ''
    const query = unit.trim().toLowerCase()
    const matches = new Map<string, Option>()
    for (const [key, line] of orderLines.entries()) {
      const value = line.unit.trim()
      if (key === index || !value) continue
      const normalized = value.toLowerCase()
      if (normalized !== query && normalized.includes(query) && !matches.has(normalized)) {
        matches.set(normalized, { value, label: value })
      }
    }
    return (
      <div className="floating-field">
        <label htmlFor={name}>Unit</label>
        <Controller control={control} name={name} render={({ field, fieldState }) => (
          <Select {...selectProps} instanceId={name} inputId={name} name={name}
            ref={field.ref} onBlur={field.onBlur} aria-invalid={fieldState.invalid}
            options={Array.from(matches.values())} filterOption={null}
            menuIsOpen={matches.size ? undefined : false}
            inputValue={unit} controlShouldRenderValue={false}
            value={unit.trim() ? { label: unit, value: unit.trim() } : null}
            onInputChange={(value, { action }) => {
              if (action === 'input-change') field.onChange(value)
            }}
            onChange={option => field.onChange(option?.value ?? '')}
            components={{ DropdownIndicator: null }}
            placeholder="" openMenuOnFocus tabSelectsValue={false} required
            menuPortalTarget={hydrated ? document.body : null}
            classNames={{ ...selectClasses, menuPortal: () => 'z-30!', input: () => '[&_input]:opacity-100!' }}
          />
        )} />
      </div>
    )
  }

  function discountField(name: 'discount' | `orderLines.${number}.discount`, label: string) {
    const message = isSubmitted ? pricing.discountErrors[name] : undefined
    const isItem = name !== 'discount'
    return (
      <div className={isItem ? 'grid items-center sm:grid-cols-[16rem_1fr] sm:gap-x-6' : ''}>
        <label className="floating-field">
          <span>{label}</span>
          <input {...register(name)} type="text" required={isItem} className={numberField} placeholder="10% or 25.00"
            aria-invalid={!!message} aria-describedby={message ? name + 'Error' : undefined} />
        </label>
        {validationMessage(message, name + 'Error', isItem ? 'pt-2 sm:pt-0' : 'pt-2')}
      </div>
    )
  }

  return (
    <form method="post" noValidate
      onDragOver={event => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        const allowed = !!uploadOffer && canUpload
        event.dataTransfer.dropEffect = allowed ? 'copy' : 'none'
        setDragging(allowed)
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={event => {
        if (!event.dataTransfer.files.length) return
        event.preventDefault()
        setDragging(false)
        if (!suggestion) void importPdf(event.dataTransfer.files)
      }}
      onChange={() => errors.root && clearErrors('root')} onSubmit={handleSubmit(async input => {
      try {
        if (uploading || processing || (quote && !reviewed)) return
        const { id } = await onSubmit(quote?.quotedTotal == null ? input : { ...input, quotedTotal: quote.quotedTotal })
        toast.custom(() => (
          <a href={`/orders/${id}`} aria-label={`Request created. View order #${id.slice(0, 8).toUpperCase()}`}
            className="group ml-auto flex w-fit items-center gap-2 rounded-xl border border-line bg-white px-4 py-3 text-base font-medium whitespace-nowrap text-ink hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2">
            <CheckCircle aria-hidden="true" className="text-green-700" />
            Request created
            <span className="ml-2 flex items-center gap-1 border-l border-line pl-4 text-muted group-hover:text-ink group-hover:underline">
              View <ArrowUpRight aria-hidden="true" />
            </span>
          </a>
        ))
      } catch (error) {
        setError('root', { message: error instanceof TRPCClientError && error.data?.code === 'UNAUTHORIZED'
          ? 'Your session expired. Sign in again in another tab, then retry.'
          : 'Could not submit the request. Check your connection and try again.' })
      }
    })}>
      <h1 className="form-enter text-4xl font-semibold tracking-tight sm:text-5xl">New request</h1>
      {saveStatus && <p role="status" className="mt-2 text-muted">{saveStatus}</p>}
      {uploadOffer && (
        <div className="mt-6 space-y-2">
          <input hidden ref={fileInput} type="file" accept="application/pdf,.pdf" aria-label="Vendor offer" onChange={event => {
            const files = event.target.files
            if (files?.length) void importPdf(files)
            event.target.value = ''
          }} />
          <div className={`relative grid min-h-28 grid-cols-[auto_minmax(0,1fr)] content-center items-center gap-x-3 rounded-xl border border-violet-600 p-4 motion-safe:transition-colors motion-safe:duration-200 sm:flex sm:min-h-24 sm:gap-x-4 sm:px-6 sm:py-5 ${
            dragging ? 'bg-violet-50 ring-1 ring-violet-600' : canUpload ? 'hover:bg-violet-50' : ''
          }`}>
            {offerStar}
            <div className="min-w-0 flex-1" aria-live="polite" aria-atomic="true">
              <div key={phase} className={`offer-change font-semibold ${suggestion ? 'sr-only sm:not-sr-only' : ''}`}>
                {dragging ? 'Drop your PDF here' : uploading ? (
                  <span className="offer-shimmer">Preparing your PDF locally…</span>
                ) : processing ? (
                  <span className="offer-shimmer">AI is analyzing your document…</span>
                ) : suggestion ? 'Offer details are ready' : (
                  <><span className="underline underline-offset-4">{quote ? 'Replace offer' : 'Choose a file'}</span> or drop a PDF</>
                )}
              </div>
              <p key={displayName} id="offer-hint" className={`offer-change text-muted ${displayName ? 'truncate' : ''} ${suggestion ? 'sm:mt-1' : 'mt-1'}`} title={displayName || undefined}>
                {displayName || (intakeEnabled ? 'OpenAI reads a masked copy. Up to 5 MB and 10 pages.' : 'AI analysis is unavailable.')}
              </p>
            </div>
            {suggestion ? (
              <div className="offer-change col-start-2 flex items-center gap-4">
                <button type="button" disabled={pending} className="min-h-11 cursor-pointer underline underline-offset-4"
                  onClick={() => setHandledJob(suggestion.handledJob)}>Dismiss</button>
                <Button variant="secondary" disabled={pending} onClick={() => applyOffer(suggestion)}>Apply</Button>
              </div>
            ) : canUpload && (
              <button type="button" aria-label={quote ? 'Replace offer' : 'Choose a file'} aria-describedby="offer-hint"
                className="absolute inset-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4"
                onClick={() => fileInput.current?.click()} />
            )}
          </div>
          {pdfError && <p role="alert">{pdfError}</p>}
          {!pdfError && !uploading && job?.status === 'failed' && <p role="alert">Could not read the offer. Try another PDF or enter the details manually.</p>}
          {!pdfError && !uploading && job?.status === 'unavailable' && <p role="status">PDF processed locally. AI is unavailable. Upload again when enabled.</p>}
        </div>
      )}
      <fieldset disabled={pending || uploading} className="mt-12 min-w-0 space-y-12 pb-10" onFocus={({ target }) => {
        if (target.matches(':focus-visible') && footer.current && target.getBoundingClientRect().bottom > footer.current.getBoundingClientRect().top - 40) {
          target.scrollIntoView({ block: 'center' })
        }
      }}>
        <div className="form-enter relative grid gap-6 has-[[aria-expanded=true]]:z-20 sm:grid-cols-2">
          <label className="floating-field sm:col-span-2"><span>Subject</span>
            <input autoFocus={!uploadOffer} placeholder=" " {...register('title')} aria-invalid={!!errors.title} className={field} maxLength={100} {...requiredText} />
          </label>
          <label className="floating-field"><span>Supplier name</span><input placeholder=" " {...register('vendorName')} aria-invalid={!!errors.vendorName} className={field} {...requiredText} /></label>
          <label className="floating-field"><span>Supplier VAT ID</span>
            <input {...register('vendorVatId')} aria-invalid={!!errors.vendorVatId} className={field} required placeholder="DE123456789"
              pattern="[A-Za-z]{2}[A-Za-z0-9]{2,12}" title="Start with the two-letter country code, followed by 2 to 12 letters or digits." />
            {validationMessage(errors.vendorVatId && (values.vendorVatId?.trim() ? 'Use a country code and 2–12 letters or digits.' : 'Required'))}
          </label>
          <div className="min-w-0">
            <div className="floating-field">
              <label htmlFor="commodity-group">Commodity group</label>
              <Controller control={control} name="commodityGroupId" render={({ field }) => (
                <Select {...selectProps} inputId="commodity-group" instanceId="commodity-group"
                  ref={field.ref} name={field.name} onBlur={field.onBlur} aria-invalid={!!errors.commodityGroupId}
                  onChange={option => field.onChange(option?.value ?? '')}
                  value={selectedGroup ?? null}
                  options={sections}
                  placeholder="Search groups" noOptionsMessage={() => 'No matching groups. Try another search.'}
                  isSearchable required />
              )} />
            </div>
            {suggestGroup && intakeEnabled && (
              <button type="button" onClick={classifyItems} disabled={!items || classifying || processing || !!suggestion}
                title={items ? 'Suggest a group from item descriptions' : 'Add an item description first'}
                className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl border border-violet-300 bg-violet-50 px-3 font-semibold text-violet-800 enabled:cursor-pointer enabled:hover:bg-violet-100 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:border-violet-100 disabled:bg-white disabled:text-violet-700 [&_svg]:size-5">
                {offerStar}
                <span className={classifying ? 'offer-shimmer' : ''}>{classifying ? 'Suggesting…' : 'Suggest group'}</span>
              </button>
            )}
          </div>
          <div>
            <label htmlFor="category" className="block text-muted">Category</label>
            <output id="category" className="mt-1 block wrap-anywhere">{selectedGroup?.category ?? '—'}</output>
          </div>
          <div className="floating-field self-start">
            <label htmlFor="currency">Currency</label>
            <Controller control={control} name="currency" render={({ field }) => (
              <Select {...selectProps} inputId="currency" instanceId="currency" name={field.name}
                options={options} ref={field.ref} onBlur={field.onBlur}
                value={currency ? { value: currency, label: currency } : null} placeholder="Select currency" aria-invalid={!!errors.currency}
                onChange={option => option && field.onChange(option.value)} />
            )} />
          </div>
        </div>

        <section className="form-enter">
          <h2 className="text-2xl font-semibold tracking-tight">Order items</h2>
          <AnimatePresence key={quote ? handledJob : undefined} initial={false}>
            {fields.map(({ id }, i) => (
              <ExpandingRow key={id} label={`Item ${i + 1}`}>
                <div className="border-t border-line pt-6">
                  <div className="grid grid-cols-2 gap-6 md:grid-cols-[7rem_7rem_minmax(0,1fr)_12rem]">
                    <label className="floating-field"><span>Quantity</span>
                      <input {...decimalField} {...register(`orderLines.${i}.quantity`)} aria-invalid={!!errors.orderLines?.[i]?.quantity} />
                      {validationMessage(errors.orderLines?.[i]?.quantity && (orderLines[i]?.quantity?.trim() ? 'Use a positive number with up to 4 decimals.' : 'Required'))}
                    </label>
                    {unitField(i)}
                    <label className="floating-field col-span-full md:col-span-1"><span>Description</span>
                      <input placeholder=" " {...register(`orderLines.${i}.description`)} aria-invalid={!!errors.orderLines?.[i]?.description} className={field} {...requiredText} />
                    </label>
                    <label className="floating-field col-span-full md:col-span-1"><span>Price per unit{currency && ` (${currency})`}</span>
                      <input {...decimalField} {...register(`orderLines.${i}.unitPrice`)} aria-invalid={!!errors.orderLines?.[i]?.unitPrice} />
                      {validationMessage(errors.orderLines?.[i]?.unitPrice && (orderLines[i]?.unitPrice?.trim() ? 'Use 0 or more with up to 4 decimals.' : 'Required'))}
                    </label>
                  </div>
                  <AnimatePresence initial={false}>
                    {orderLines[i]?.discountEnabled && (
                      <ExpandingRow key="discount" label="Item discount details">
                        {discountField(`orderLines.${i}.discount`, 'Item discount')}
                      </ExpandingRow>
                    )}
                  </AnimatePresence>
                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-6">
                    <label className="flex min-h-11 cursor-pointer items-center gap-2">
                      <input type="checkbox" className="size-5 accent-ink"
                        {...register(`orderLines.${i}.discountEnabled`, {
                          onChange: event => {
                            if (event.target.checked) requestAnimationFrame(() => setFocus(`orderLines.${i}.discount`))
                            else setValue(`orderLines.${i}.discount`, '')
                          },
                        })} />
                      Discount provided
                    </label>
                    <p className="ml-auto flex flex-1 flex-wrap justify-end gap-x-3 text-right text-muted tabular-nums">
                      Total cost <span>{format(pricing.lineTotals[i])}</span>
                    </p>
                    {fields.length > 1 && <Button variant="secondary" className="size-11 shrink-0 px-0" aria-label={`Remove item ${i + 1}`} onClick={() => remove(i)}>
                      <TrashIcon aria-hidden="true" />
                    </Button>}
                  </div>
                </div>
              </ExpandingRow>
            ))}
          </AnimatePresence>
          <Button className="mt-6 w-full" variant="secondary" onClick={() => append(emptyLine, { shouldFocus: false })}>Add item</Button>
        </section>

        <section className="form-enter grid gap-6">
          <h2 className="text-2xl font-semibold tracking-tight">Pricing</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="floating-field"><span>Tax rate (%)</span>
                <input {...decimalField} {...register('taxRate')} aria-invalid={!!errors.taxRate} />
                {validationMessage(errors.taxRate && (taxRate?.trim() ? 'Use 0–100 with up to 2 decimals.' : 'Required'))}
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" {...register('pricesIncludeTax')} aria-invalid={!!errors.pricesIncludeTax} className="size-5 accent-ink" />Unit prices include tax
              </label>
            </div>
            {discountField('discount', 'Order discount')}
          </div>
          <label className="floating-field"><span>Notes (optional)</span>
            <textarea placeholder=" " {...register('notes')} aria-invalid={!!errors.notes} rows={3} className={field + ' py-3'} />
          </label>
        </section>

        <div className="form-enter border-t border-line pt-6 tabular-nums [&>p+p]:mt-3">
          {isSubmitted && validationMessage(pricing.orderError && `${pricing.orderError}. Reduce the quantity or unit price.`, undefined, 'pb-3')}
          <p className="flex justify-between text-muted">Subtotal <span>{format(pricing.amounts?.subtotal)}</span></p>
          <p className="flex justify-between text-muted">Tax <span>{format(pricing.amounts?.tax)}</span></p>
          <p className="flex flex-wrap justify-between gap-2 text-xl font-semibold">Total cost <output aria-label="Total cost">{format(pricing.amounts?.totalCost)}</output></p>
          {quote?.quotedTotal != null && (
            pricing.amounts && (pricing.amounts.quoteMismatch || (quote.currency && quote.currency !== currency)) ? (
              <div role="alert" className="mt-4 flex items-start gap-3 rounded-xl border border-yellow-300 bg-yellow-50 p-4 text-yellow-950">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-6 shrink-0 text-yellow-800">
                  <path d="M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v5m0 3h.01" />
                </svg>
                <div className="min-w-0">
                  <p className="font-semibold">The totals don’t match</p>
                  <p className="mt-1 wrap-anywhere">The offer lists {quote.currency} {quote.quotedTotal.toFixed(2)}. Check the item prices, discounts, currency and tax.</p>
                </div>
              </div>
            ) : <p className="text-right">Offer total {quote.currency} {quote.quotedTotal.toFixed(2)}</p>
          )}
          {quote && <label className="mt-4 flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5 shrink-0 accent-ink" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
            I checked the details against the offer.
          </label>}
        </div>
      </fieldset>
      <div ref={footer} className="form-enter sticky bottom-0 z-10 bg-white pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-linear-to-t before:from-white before:to-transparent">
        {validationMessage(errors.root?.message, undefined, 'pb-3')}
        <Button type="submit" disabled={classifying || uploading || processing || (!!quote && !reviewed)} pending={pending} loadingLabel="Submitting…" className="w-full" size="large">Submit a request</Button>
      </div>
    </form>
  )
}
