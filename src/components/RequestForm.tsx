import { AnimatePresence, motion } from 'motion/react'
import countryToCurrency from 'country-to-currency'
import { toast } from 'sonner'
import { useHydrated } from '@tanstack/react-router'
import { z } from 'zod'
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { TRPCClientError } from '@trpc/client'
import { useMemo, useRef } from 'react'
import Select, { type ClassNamesConfig } from 'react-select'
import { calculatePricing, previewLineTotal, pricingSchema, requestSchema, type Discount } from '../pricing'
import CheckCircle from '../icons/check-circle.svg?react'
import ArrowUpRight from '../icons/arrow-up-right.svg?react'
import TrashIcon from '../icons/trash.svg?react'
import { ExpandingRow } from './ExpandingRow'
import { useExpansion } from './useExpansion'
import { Button } from './Button'

type Props = {
  currencies: string[]
  groups: { id: number; name: string }[]
  onSubmit: (input: z.output<typeof requestSchema>) => Promise<{ id: string }>
}

const field = 'block min-h-14 w-full min-w-0 rounded-xl border border-muted bg-white px-3 font-normal focus:border-ink focus:ring-1 focus:ring-ink focus:outline-none'
const numberField = field + ' text-right tabular-nums'
const decimalField = {
  type: 'text', inputMode: 'decimal', required: true, placeholder: ' ', className: numberField,
  pattern: '[0-9]*[.,]?[0-9]+', title: 'Enter a number using a comma or period for decimals.',
} as const
const requiredText = { required: true, pattern: '.*\\S.*', title: 'Enter a value other than spaces.' }

const discountPattern = /^([0-9]+(?:[.,][0-9]{1,2})?)\s*(%)?$/

function decimal(text: string) {
  const value = text.trim()
  return /^[0-9]*[.,]?[0-9]+$/.test(value) ? Number(value.replace(',', '.')) : NaN
}

function parseDiscount(text: string): Discount {
  const match = discountPattern.exec(text.trim())
  return {
    type: match?.[2] ? 'percentage' : 'fixed',
    value: match ? decimal(match[1]) : NaN,
  }
}

const emptyLine = { description: '', unit: '', quantity: '1', unitPrice: '', discountEnabled: false, discount: '' }
const lineInput = z.object({
  description: z.string(), unit: z.string(), quantity: z.string(), unitPrice: z.string(),
  discountEnabled: z.boolean(), discount: z.string(),
})
const formInput = z.object({
  title: z.string(), vendorName: z.string(), vendorVatId: z.string(), commodityGroupId: z.string(),
  notes: z.string(), currency: z.string(), taxRate: z.string(), pricesIncludeTax: z.boolean(),
  discount: z.string(), orderLines: z.array(lineInput),
})
type FormValues = z.input<typeof formInput>

const pricingKeys = ['currency', 'taxRate', 'pricesIncludeTax', 'discount', 'orderLines'] as const
type PricingValues = Pick<FormValues, typeof pricingKeys[number]>

function parsePricing({ currency, taxRate, pricesIncludeTax, discount, orderLines }: PricingValues) {
  return {
    currency, taxRate: decimal(taxRate), pricesIncludeTax,
    discount: discount.trim() ? parseDiscount(discount) : undefined,
    orderLines: orderLines.map(({ description, unit, quantity, unitPrice, discountEnabled, discount }) => ({
      description, unit, quantity: decimal(quantity), unitPrice: decimal(unitPrice),
      discount: discountEnabled ? parseDiscount(discount) : undefined,
    })),
  }
}

const formSchema = formInput.transform<z.input<typeof requestSchema>>(values => ({
  ...values, ...parsePricing(values), commodityGroupId: Number(values.commodityGroupId),
})).pipe(requestSchema)

function preview(values: PricingValues) {
  const input = parsePricing(values)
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
    discountErrors[name] = issue.code === 'custom' ? issue.message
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
  noOptionsMessage: () => 'px-3 py-3 text-muted',
}

export function RequestForm({ groups, currencies, onSubmit }: Props) {
  const footer = useRef<HTMLDivElement>(null)
  const { control, register, handleSubmit, setError, clearErrors, setValue,
    formState: { errors, isSubmitting: pending },
  } = useForm<FormValues, unknown, z.output<typeof requestSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: '', vendorName: '', vendorVatId: '', commodityGroupId: '', notes: '',
      currency: 'EUR', taxRate: '0', pricesIncludeTax: false, discount: '', orderLines: [emptyLine],
    },
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'orderLines' })
  const [currency, taxRate, pricesIncludeTax, discount, orderLines] = useWatch({ control, name: pricingKeys })
  const pricing = preview({ currency, taxRate, pricesIncludeTax, discount, orderLines })
  const hydrated = useHydrated()
  const options = useMemo(() => currencyOptions(currencies, hydrated ? navigator.languages : []), [currencies, hydrated])
  const money = new Intl.NumberFormat(hydrated ? undefined : 'en-US', { style: 'currency', currency })
  const format = (value?: string) => value === undefined ? '—' : money.format(Number(value))

  const selectProps = {
    classNames: selectClasses, unstyled: true, isDisabled: pending,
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
    const message = pricing.discountErrors[name]
    const isItem = name !== 'discount'
    return (
      <div className={isItem ? 'grid items-center sm:grid-cols-[16rem_1fr] sm:gap-x-6' : ''}>
        <label className="floating-field">
          <span>{label}</span>
          <input autoFocus={isItem} {...register(name)} type="text" required={isItem} className={numberField} placeholder="10% or 25.00"
            aria-invalid={!!message} aria-describedby={message ? name + 'Error' : undefined} />
        </label>
        {validationMessage(message, name + 'Error', isItem ? 'pt-2 sm:pt-0' : 'pt-2')}
      </div>
    )
  }

  return (
    <form method="post" noValidate onChange={() => errors.root && clearErrors('root')} onSubmit={handleSubmit(async input => {
      try {
        const { id } = await onSubmit(input)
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
      <fieldset disabled={pending} className="mt-12 min-w-0 space-y-12 pb-10" onFocus={({ target }) => {
        if (target.matches(':focus-visible') && footer.current && target.getBoundingClientRect().bottom > footer.current.getBoundingClientRect().top - 40) {
          target.scrollIntoView({ block: 'center' })
        }
      }}>
        <div className="form-enter relative grid gap-6 has-[[aria-expanded=true]]:z-20 sm:grid-cols-2">
          <label className="floating-field sm:col-span-2"><span>Subject</span>
            <input autoFocus placeholder=" " {...register('title')} aria-invalid={!!errors.title} className={field} maxLength={100} {...requiredText} />
          </label>
          <label className="floating-field"><span>Supplier name</span><input placeholder=" " {...register('vendorName')} aria-invalid={!!errors.vendorName} className={field} {...requiredText} /></label>
          <label className="floating-field"><span>Supplier VAT ID</span>
            <input {...register('vendorVatId')} aria-invalid={!!errors.vendorVatId} className={field} required placeholder="DE123456789"
              pattern="[A-Za-z]{2}[A-Za-z0-9]{2,12}" title="Start with the two-letter country code, followed by 2 to 12 letters or digits." />
            {validationMessage(errors.vendorVatId && 'Enter a two-letter country code followed by 2 to 12 letters or digits.')}
          </label>
          <div className="floating-field">
            <label htmlFor="commodity-group">Commodity group</label>
            <Controller control={control} name="commodityGroupId" render={({ field }) => (
              <Select {...selectProps} inputId="commodity-group" instanceId="commodity-group"
                ref={field.ref} name={field.name} onBlur={field.onBlur} aria-invalid={!!errors.commodityGroupId}
                onChange={option => field.onChange(option?.value ?? '')}
                options={groups.map(group => ({ label: group.name, value: String(group.id) }))}
                placeholder="Search groups" noOptionsMessage={() => 'No matching groups. Try another search.'}
                isSearchable required />
            )} />
          </div>
          <div className="floating-field">
            <label htmlFor="currency">Currency</label>
            <Controller control={control} name="currency" render={({ field }) => (
              <Select {...selectProps} inputId="currency" instanceId="currency" name={field.name}
                options={options} ref={field.ref} onBlur={field.onBlur}
                value={{ value: currency, label: currency }}
                onChange={option => option && field.onChange(option.value)} />
            )} />
          </div>
        </div>

        <section className="form-enter">
          <h2 className="text-2xl font-semibold tracking-tight">Order items</h2>
          <AnimatePresence initial={false}>
            {fields.map(({ id }, i) => (
              <ExpandingRow key={id} label={`Item ${i + 1}`}>
                <div className="border-t border-line pt-6">
                  <div className="grid grid-cols-2 gap-6 md:grid-cols-[7rem_7rem_minmax(0,1fr)_12rem]">
                    <label className="floating-field"><span>Quantity</span>
                      <input {...decimalField} {...register(`orderLines.${i}.quantity`)} aria-invalid={!!errors.orderLines?.[i]?.quantity} />
                      {validationMessage(errors.orderLines?.[i]?.quantity && 'Enter a positive quantity with up to 4 decimal places.')}
                    </label>
                    {unitField(i)}
                    <label className="floating-field col-span-full md:col-span-1"><span>Description</span>
                      <input placeholder=" " {...register(`orderLines.${i}.description`)} aria-invalid={!!errors.orderLines?.[i]?.description} className={field} {...requiredText} />
                    </label>
                    <label className="floating-field col-span-full md:col-span-1"><span>Price per unit ({currency})</span>
                      <input {...decimalField} {...register(`orderLines.${i}.unitPrice`)} aria-invalid={!!errors.orderLines?.[i]?.unitPrice} />
                      {validationMessage(errors.orderLines?.[i]?.unitPrice && 'Enter a nonnegative price with up to 4 decimal places.')}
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
                            if (!event.target.checked) setValue(`orderLines.${i}.discount`, '')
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
                {validationMessage(errors.taxRate && 'Enter a rate from 0 to 100 with up to 2 decimal places.')}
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
          {validationMessage(pricing.orderError && `${pricing.orderError}. Reduce the quantity or unit price.`, undefined, 'pb-3')}
          <p className="flex justify-between text-muted">Subtotal <span>{format(pricing.amounts?.subtotal)}</span></p>
          <p className="flex justify-between text-muted">Tax <span>{format(pricing.amounts?.tax)}</span></p>
          <p className="flex flex-wrap justify-between gap-2 text-xl font-semibold">Total cost <output>{format(pricing.amounts?.totalCost)}</output></p>
        </div>
      </fieldset>
      <div ref={footer} className="form-enter sticky bottom-0 z-10 bg-white pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-linear-to-t before:from-white before:to-transparent">
        {validationMessage(errors.root?.message, undefined, 'pb-3')}
        <Button type="submit" pending={pending} loadingLabel="Submitting…" className="w-full" size="large">Submit request</Button>
      </div>
    </form>
  )
}
