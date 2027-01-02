'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { discardDriveUploads, submitFinancingApplication, type ApplicationInput } from './actions'
import { formatRupiah, getFinancingOptions } from '@/lib/financing-plan'
import {
  getDefaultDepartureTenor,
  getDepartureTenorOptions,
  getDepartureUjrahRate,
  isAllowedDepartureTenor,
} from '@/lib/departure-financing'
import {
  getDefaultFullCoverTenor,
  getFullCoverChargeRates,
  getFullCoverTenorOptions,
  isAllowedFullCoverTenor,
} from '@/lib/full-cover-budget'
import {
  ACCEPTED_DOCUMENT_TYPES,
  DOCUMENT_DEFINITIONS,
  MAX_DOCUMENT_SIZE_BYTES,
  getKtpDocumentIndex,
} from '@/lib/documents'
import { getFirebaseClientAuth } from '@/lib/firebase-client'
import { onAuthStateChanged } from 'firebase/auth'
import {
  ensureApplicantAccount,
  isAppAccount,
  preloadGoogleSignIn,
  resolveUserDestination,
  signInWithDemoAccount,
  signInWithGoogleAccount,
} from '@/lib/auth-client'
import { uploadToDrive } from '@/lib/upload-client'
import { OrbitMark, RocketLoader } from './_components/orbit-mark'
import { FormSelect } from './_components/form-select'
import { BirthDatePicker } from './_components/date-picker'
import { InstallAppButton } from './_components/install-app-button'
import {
  getDashboardSummary,
  submitAlumniFinancingByUser,
  type AlumniPrefillSummary,
} from './dashboard/actions'
import {
  ALUMNI_BUSINESS_SECTOR_LABELS,
  calculateAlumniMarginAmount,
  type AlumniBusinessSector,
  type ItemProcurementPlan,
} from '@/lib/murabahah-financing'

// Efek riak (ripple) ala Material/Google: lingkaran menyebar dari titik sentuh.
const triggerRipple = (event: React.PointerEvent<HTMLElement>) => {
  const element = event.currentTarget
  const rect = element.getBoundingClientRect()
  element.style.setProperty('--ripple-x', `${event.clientX - rect.left}px`)
  element.style.setProperty('--ripple-y', `${event.clientY - rect.top}px`)
  element.style.setProperty('--ripple-size', `${Math.hypot(rect.width, rect.height) * 2}px`)
  element.removeAttribute('data-ripple')
  void element.offsetWidth // mulai ulang animasi bila ditekan berulang
  element.setAttribute('data-ripple', '')
}

type Product = ApplicationInput['product']
type WizardProduct = Product | 'ALUMNI_FINANCING'

type AlumniWizardForm = {
  businessName: string
  businessSector: AlumniBusinessSector
  businessAddress: string
  businessCity: string
  businessProvince: string
  businessDescription: string
  items: ItemProcurementPlan[]
  requestedAmount: string
  downPaymentAmount: string
  tenorMonths: number
  phone: string
  disbursementBankName: string
  disbursementBankAccount: string
  disbursementAccountHolder: string
  understandsMurabahah: boolean
  acceptsDataProcessing: boolean
}

const initialAlumniForm: AlumniWizardForm = {
  businessName: '',
  businessSector: 'PETERNAKAN',
  businessAddress: '',
  businessCity: '',
  businessProvince: '',
  businessDescription: '',
  items: [
    {
      itemName: '',
      quantity: '',
      specification: '',
      supplierName: '',
      estimatedCost: 10_000_000,
    },
  ],
  requestedAmount: '10000000',
  downPaymentAmount: '0',
  tenorMonths: 12,
  phone: '',
  disbursementBankName: '',
  disbursementBankAccount: '',
  disbursementAccountHolder: '',
  understandsMurabahah: false,
  acceptsDataProcessing: false,
}

const formatAmountInput = (value: string) => {
  const digits = value.replace(/\D/g, '')
  if (!digits) return ''
  return digits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}
const isIndonesianDate = (value: string) => {
  const match = value.trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/)
  if (!match) return false
  const months: Record<string, number> = {
    januari: 0,
    februari: 1,
    maret: 2,
    april: 3,
    mei: 4,
    juni: 5,
    juli: 6,
    agustus: 7,
    september: 8,
    oktober: 9,
    november: 10,
    desember: 11,
  }
  const month = months[match[2].toLowerCase()]
  if (month === undefined) return false
  const date = new Date(Number(match[3]), month, Number(match[1]))
  return (
    date.getFullYear() === Number(match[3]) &&
    date.getMonth() === month &&
    date.getDate() === Number(match[1])
  )
}
const formatIndonesianDate = (date: Date) =>
  `${date.getDate()} ${date.toLocaleDateString('id-ID', { month: 'long' })} ${date.getFullYear()}`
const formatIsoDateIndonesian = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return ''
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return date.getFullYear() === Number(match[1]) &&
    date.getMonth() === Number(match[2]) - 1 &&
    date.getDate() === Number(match[3])
    ? formatIndonesianDate(date)
    : ''
}
const parseIndonesianDateToIso = (value: string) => {
  const match = value.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/)
  if (!match) return ''
  const months: Record<string, number> = {
    januari: 1,
    februari: 2,
    maret: 3,
    april: 4,
    mei: 5,
    juni: 6,
    juli: 7,
    agustus: 8,
    september: 9,
    oktober: 10,
    november: 11,
    desember: 12,
  }
  const month = months[match[2].toLowerCase()]
  if (!month) return ''
  const day = Number(match[1])
  const year = Number(match[3])
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : ''
}

const FULL_COVER_NEEDS = [
  ['MEDICAL', 'Biaya pendaftaran & MCU'],
  ['LANGUAGE_TRAINING', 'Biaya Pelatihan tahap 1 (Pelatihan bahasa)'],
  ['LANGUAGE_ALLOWANCE', 'Uang saku Pelatihan tahap 1 (Pelatihan bahasa)'],
  ['SKILL_TRAINING', 'Biaya Pelatihan tahap 2 (Pelatihan keterampilan)'],
  ['SKILL_ALLOWANCE', 'Uang saku Pelatihan tahap 2 (Pelatihan keterampilan)'],
  ['DOCUMENT', 'Biaya pengurusan dokumen keberangkatan'],
  ['ALLOWANCE', 'Biaya uang saku keberangkatan'],
] as const

const initialForm: ApplicationInput = {
  product: 'FULL_COVER',
  applicantName: '',
  guardianName: '',
  phone: '',
  lpkName: '',
  personalBankName: '',
  personalBankAccountNumber: '',
  personalBankAccountName: '',
  lpkBankName: '',
  lpkBankAccountNumber: '',
  lpkBankAccountName: '',
  birthPlace: '',
  birthDate: '',
  idCardNumber: '',
  gender: 'MALE',
  religion: 'ISLAM',
  idCardAddress: '',
  domicileSameAsIdCard: false,
  domicileAddress: '',
  domicilePostalCode: '',
  destination: 'JAPAN',
  trainingStarted: false,
  trainingCompleted: false,
  hasPassport: false,
  hasWorkContract: false,
  guardianApproval: false,
  placementPassed: false,
  coeStatus: 'NOT_STARTED',
  visaStatus: 'NOT_STARTED',
  languageLevel: 'NOT_STARTED',
  trainingStartDate: '',
  languageTrainingMonths: '',
  skillTrainingMonths: '',
  fullCoverInvoiceAmount: '',
  requiresTrainingAllowance: false,
  requiresAccommodation: false,
  estimatedDeparture: '',
  outstandingLPKAmount: '',
  financingAmount: '',
  tenorMonths: '18',
  selectedNeeds: [],
  understandsWakalah: false,
  acceptsDataProcessing: false,
}

const APPLICATION_DRAFT_KEY = 'venturego.application-draft.v1'
const applicationSteps = [
  { step: 1, label: 'Program' },
  { step: 2, label: 'Kesiapan' },
  { step: 3, label: 'Data diri' },
  { step: 4, label: 'Kebutuhan' },
  { step: 5, label: 'Rekening' },
  { step: 6, label: 'Tinjau' },
]

function GoogleIcon({ className = 'size-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 6-1.08 8-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.12 1.16-3.17 0-5.86-2.14-6.82-5.03H1.14v3.15C3.15 21.32 7.28 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.18 14.17c-.24-.72-.38-1.49-.38-2.17s.14-1.45.38-2.17V6.68H1.14C.41 8.13 0 9.77 0 12s.41 3.87 1.14 5.32l4.04-3.15Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.28 0 3.15 2.68 1.14 6.68l4.04 3.15c.96-2.89 3.65-5.08 6.82-5.08Z"
      />
    </svg>
  )
}

export default function HomePage() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [wizardProduct, setWizardProduct] = useState<WizardProduct>('FULL_COVER')
  const [form, setForm] = useState(initialForm)
  const [alumniForm, setAlumniForm] = useState<AlumniWizardForm>(initialAlumniForm)
  const [documentFiles, setDocumentFiles] = useState<Record<string, File | null>>({})
  const [ktpFile, setKtpFile] = useState<File | null>(null)
  const [step3Error, setStep3Error] = useState('')
  const [result, setResult] = useState<{ id?: string; error?: string }>({})
  const [isPending, startTransition] = useTransition()
  const [pendingSignIn, setPendingSignIn] = useState<'user' | 'admin' | 'google' | ''>('')
  const [signInError, setSignInError] = useState('')
  const [redirecting, setRedirecting] = useState(false)
  const [draftReady, setDraftReady] = useState(false)
  const [stepError, setStepError] = useState('')
  const [isEligibleAlumni, setIsEligibleAlumni] = useState(false)
  const [alumniPrefill, setAlumniPrefill] = useState<AlumniPrefillSummary | null>(null)
  const [alumniAuthChecked, setAlumniAuthChecked] = useState(false)

  useEffect(() => {
    if (window.location.hostname === '127.0.0.1') {
      const nextUrl = new URL(window.location.href)
      nextUrl.hostname = 'localhost'
      window.location.replace(nextUrl.toString())
      return
    }
    preloadGoogleSignIn()?.catch(() => {})
    const params = new URLSearchParams(window.location.search)
    const requestedProduct = params.get('product')
    const requestedStep = Number(params.get('step'))
    const returnToLogin = params.get('login') === 'true'
    const hasFormIntent =
      returnToLogin ||
      params.has('step') ||
      params.get('apply') === 'true' ||
      params.get('baru') === 'true'
    if (requestedProduct === 'FULL_COVER' || requestedProduct === 'DEPARTURE_BRIDGING') {
      setWizardProduct(requestedProduct)
      setForm((current) => ({
        ...current,
        product: requestedProduct,
        tenorMonths: String(
          requestedProduct === 'DEPARTURE_BRIDGING'
            ? getDefaultDepartureTenor(current.destination)
            : getDefaultFullCoverTenor(current.destination),
        ),
        ...(requestedProduct === 'DEPARTURE_BRIDGING'
          ? { financingAmount: String(getFinancingOptions(current.destination)[0].amount) }
          : {}),
      }))
    } else if (requestedProduct === 'ALUMNI_FINANCING') {
      setWizardProduct('ALUMNI_FINANCING')
    }
    if (returnToLogin) {
      setStep(0)
      try {
        sessionStorage.removeItem(APPLICATION_DRAFT_KEY)
      } catch {
        // Ignore unavailable storage.
      }
    } else if (requestedStep >= 1 && requestedStep <= 6) {
      setStep(requestedStep)
    } else if (params.get('apply') === 'true' || params.get('baru') === 'true') {
      setStep(1)
    } else if (!hasFormIntent) {
      try {
        const saved = sessionStorage.getItem(APPLICATION_DRAFT_KEY)
        if (saved) {
          const draft = JSON.parse(saved) as {
            wizardProduct?: WizardProduct
            form?: Partial<ApplicationInput>
            alumniForm?: Partial<AlumniWizardForm>
            step?: number
          }
          if (
            draft.wizardProduct === 'FULL_COVER' ||
            draft.wizardProduct === 'DEPARTURE_BRIDGING' ||
            draft.wizardProduct === 'ALUMNI_FINANCING'
          ) {
            setWizardProduct(draft.wizardProduct)
          }
          if (draft.alumniForm && typeof draft.alumniForm === 'object') {
            setAlumniForm({
              ...initialAlumniForm,
              ...draft.alumniForm,
              items:
                Array.isArray(draft.alumniForm.items) && draft.alumniForm.items.length > 0
                  ? draft.alumniForm.items
                  : initialAlumniForm.items,
              disbursementBankName: '',
              disbursementBankAccount: '',
              disbursementAccountHolder: '',
            })
          }
          if (draft.form && typeof draft.form === 'object') {
            const restoredForm = {
              ...initialForm,
              ...draft.form,
              personalBankName: '',
              personalBankAccountNumber: '',
              personalBankAccountName: '',
              lpkBankName: '',
              lpkBankAccountNumber: '',
              lpkBankAccountName: '',
            }
            if (
              restoredForm.product === 'DEPARTURE_BRIDGING' &&
              !getFinancingOptions(restoredForm.destination).some(
                (option) => String(option.amount) === restoredForm.financingAmount,
              )
            ) {
              restoredForm.financingAmount = String(
                getFinancingOptions(restoredForm.destination)[0].amount,
              )
            }
            if (restoredForm.product === 'DEPARTURE_BRIDGING') {
              if (!isAllowedDepartureTenor(restoredForm.tenorMonths, restoredForm.destination)) {
                restoredForm.tenorMonths = String(
                  getDefaultDepartureTenor(restoredForm.destination),
                )
              }
            } else if (
              !isAllowedFullCoverTenor(restoredForm.tenorMonths, restoredForm.destination)
            ) {
              restoredForm.tenorMonths = String(getDefaultFullCoverTenor(restoredForm.destination))
            }
            if (!draft.wizardProduct) {
              setWizardProduct(restoredForm.product)
            }
            setForm(restoredForm)
            const savedStep =
              draft.step && draft.step >= 5
                ? 5
                : applicationSteps.some((item) => item.step === draft.step)
                  ? draft.step!
                  : 1
            setStep(savedStep)
          }
        }
      } catch {
        try {
          sessionStorage.removeItem(APPLICATION_DRAFT_KEY)
        } catch {
          // Ignore unavailable storage.
        }
      }
    }
    setDraftReady(true)
  }, [])

  useEffect(() => {
    if (!draftReady || step === 0) return
    try {
      sessionStorage.setItem(
        APPLICATION_DRAFT_KEY,
        JSON.stringify({
          wizardProduct,
          form: {
            ...form,
            personalBankName: '',
            personalBankAccountNumber: '',
            personalBankAccountName: '',
            lpkBankName: '',
            lpkBankAccountNumber: '',
            lpkBankAccountName: '',
          },
          alumniForm: {
            ...alumniForm,
            disbursementBankName: '',
            disbursementBankAccount: '',
            disbursementAccountHolder: '',
          },
          step,
        }),
      )
    } catch {
      // Storage may be unavailable or full; the in-memory form remains usable.
    }
  }, [draftReady, wizardProduct, form, alumniForm, step])

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    try {
      unsubscribe = onAuthStateChanged(getFirebaseClientAuth(), async (user) => {
        const params = new URLSearchParams(window.location.search)
        if (!active || !isAppAccount(user)) {
          if (active) {
            setIsEligibleAlumni(false)
            setAlumniPrefill(null)
            setAlumniAuthChecked(true)
            if (params.get('product') === 'ALUMNI_FINANCING') {
              setWizardProduct('FULL_COVER')
              setStep(1)
            }
          }
          return
        }
        const hasFormIntent =
          params.has('step') || params.get('apply') === 'true' || params.get('baru') === 'true'
        if (!hasFormIntent) setRedirecting(true)
        const destination = await resolveUserDestination(user)
        if (!active) return
        if (hasFormIntent && destination !== '/admin') {
          try {
            const summary = await getDashboardSummary(await user.getIdToken())
            if (active && summary.ok) {
              setIsEligibleAlumni(summary.isEligibleAlumni)
              setAlumniPrefill(summary.alumniPrefill)
              if (summary.isEligibleAlumni && summary.alumniPrefill) {
                const pre = summary.alumniPrefill
                setAlumniForm((current) => ({
                  ...current,
                  phone: current.phone || pre.phone || '',
                  disbursementBankName: current.disbursementBankName || pre.bankName || '',
                  disbursementBankAccount:
                    current.disbursementBankAccount || pre.bankAccountNumber || '',
                  disbursementAccountHolder:
                    current.disbursementAccountHolder ||
                    pre.bankAccountName ||
                    pre.applicantName ||
                    '',
                }))
              }
              if (!summary.isEligibleAlumni && params.get('product') === 'ALUMNI_FINANCING') {
                setWizardProduct('FULL_COVER')
                setStep(1)
                setStepError(
                  'Program Modal Usaha Alumni hanya tersedia bagi alumni yang telah melunasi program sebelumnya.',
                )
              }
            }
          } catch {
            // Keep default eligibility state if summary lookup fails
          } finally {
            if (active) setAlumniAuthChecked(true)
          }
          return
        }
        setRedirecting(true)
        router.replace(destination)
      })
    } catch {
      return
    }
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [router])

  const signInAs = async (role: 'user' | 'admin' | 'google') => {
    setSignInError('')
    setPendingSignIn(role)
    try {
      const user =
        role === 'google' ? await signInWithGoogleAccount() : await signInWithDemoAccount(role)
      const destination = await resolveUserDestination(user)
      router.push(destination)
    } catch (error) {
      const code = (error as { code?: string })?.code
      if (code === 'gis/popup_closed' || code === 'auth/popup-closed-by-user') {
        setPendingSignIn('') // pengguna menutup popup sendiri; bukan galat
        return
      }
      setSignInError(
        role === 'google'
          ? code === 'auth/unauthorized-domain'
            ? 'Gunakan alamat http://localhost:3000 agar login Google diizinkan sistem.'
            : code === 'gis/popup_failed_to_open'
              ? 'Popup login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.'
              : 'Tidak dapat masuk dengan Google. Silakan coba lagi.'
          : `Tidak dapat masuk sebagai ${role === 'admin' ? 'admin' : 'user'} demo. Silakan coba lagi.`,
      )
      setPendingSignIn('')
    }
  }
  const set = <K extends keyof ApplicationInput>(key: K, value: ApplicationInput[K]) => {
    setStepError('')
    setForm((current) => ({ ...current, [key]: value }))
  }
  const setAlumni = <K extends keyof AlumniWizardForm>(key: K, value: AlumniWizardForm[K]) => {
    setStepError('')
    setAlumniForm((current) => ({ ...current, [key]: value }))
  }
  const calcItemsTotal = (items: ItemProcurementPlan[]) =>
    items.reduce((sum, item) => sum + (Number(item.estimatedCost) || 0), 0)

  const syncAlumniFromItems = (
    current: AlumniWizardForm,
    nextItems: ItemProcurementPlan[],
  ): AlumniWizardForm => {
    const nextTotal = calcItemsTotal(nextItems)
    const currentDp = Math.max(0, Number((current.downPaymentAmount ?? '').replace(/\D/g, '')) || 0)
    const nextDp = Math.min(currentDp, nextTotal)
    const nextPagu = Math.max(0, nextTotal - nextDp)
    return {
      ...current,
      items: nextItems,
      downPaymentAmount: nextDp > 0 ? String(nextDp) : '0',
      requestedAmount: String(nextPagu),
    }
  }

  const updateAlumniItem = (
    index: number,
    field: keyof ItemProcurementPlan,
    value: string | number,
  ) => {
    setStepError('')
    setAlumniForm((current) => {
      const nextItems = [...current.items]
      nextItems[index] = { ...nextItems[index], [field]: value }
      if (field === 'estimatedCost') {
        return syncAlumniFromItems(current, nextItems)
      }
      return { ...current, items: nextItems }
    })
  }
  const handleAlumniPaguChange = (rawValue: string) => {
    setStepError('')
    const digits = rawValue.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
    const nextPagu = Number(digits) || 0
    setAlumniForm((current) => {
      const total = calcItemsTotal(current.items)
      if (total > 0 && nextPagu >= total) {
        return { ...current, requestedAmount: digits || '0', downPaymentAmount: '0' }
      }
      const nextDp = Math.max(0, total - nextPagu)
      return {
        ...current,
        requestedAmount: digits || '0',
        downPaymentAmount: nextDp > 0 ? String(nextDp) : '0',
      }
    })
  }
  const handleAlumniDownPaymentChange = (rawValue: string) => {
    setStepError('')
    const digits = rawValue.replace(/\D/g, '')
    const rawDp = Number(digits) || 0
    setAlumniForm((current) => {
      const total = calcItemsTotal(current.items)
      const nextDp = total > 0 ? Math.min(rawDp, total) : rawDp
      const nextPagu = total > 0 ? Math.max(0, total - nextDp) : 0
      return {
        ...current,
        downPaymentAmount: nextDp > 0 ? String(nextDp) : '0',
        requestedAmount: total > 0 ? String(nextPagu) : current.requestedAmount,
      }
    })
  }
  const addAlumniItem = () => {
    setStepError('')
    setAlumniForm((current) => ({
      ...current,
      items: [
        ...current.items,
        { itemName: '', quantity: '', specification: '', supplierName: '', estimatedCost: 0 },
      ],
    }))
  }
  const removeAlumniItem = (index: number) => {
    setStepError('')
    setAlumniForm((current) => {
      if (current.items.length <= 1) return current
      const nextItems = current.items.filter((_, i) => i !== index)
      return syncAlumniFromItems(current, nextItems)
    })
  }
  const isAlumniProduct = wizardProduct === 'ALUMNI_FINANCING'
  const isDeparture = wizardProduct === 'DEPARTURE_BRIDGING'
  const alumniPrincipalNum = Math.max(0, Number(alumniForm.requestedAmount.replace(/\D/g, '')) || 0)
  const alumniDownPaymentNum = Math.max(
    0,
    Number((alumniForm.downPaymentAmount ?? '').replace(/\D/g, '')) || 0,
  )
  const alumniTotalAssetCostEstimate = alumniPrincipalNum + alumniDownPaymentNum
  const alumniItemsTotalCost = alumniForm.items.reduce(
    (sum, item) => sum + (Number(item.estimatedCost) || 0),
    0,
  )
  const alumniNetDisbursedEstimate = alumniPrincipalNum
  const alumniMarginEstimate = calculateAlumniMarginAmount(
    alumniPrincipalNum,
    alumniForm.tenorMonths,
  )
  const alumniTotalObligationEstimate = alumniPrincipalNum + alumniMarginEstimate
  const alumniMonthlyInstallmentEstimate =
    alumniForm.tenorMonths > 0
      ? Math.floor(alumniTotalObligationEstimate / alumniForm.tenorMonths)
      : 0
  const alumniMarginPctLabel =
    alumniPrincipalNum > 0
      ? `${Number(((alumniMarginEstimate / alumniPrincipalNum) * 100).toFixed(1)).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
      : '0%'
  const alumniItemsValid =
    alumniForm.items.length > 0 &&
    alumniForm.items.every(
      (item) =>
        item.itemName.trim().length >= 3 &&
        (item.quantity ?? '').trim().length >= 1 &&
        (item.specification ?? '').trim().length >= 2 &&
        (item.supplierName ?? '').trim().length >= 3,
    )
  const departureFinancingOptions = getFinancingOptions(form.destination)
  const hasValidDepartureFinancingAmount = departureFinancingOptions.some(
    (option) => option.amount === Number(form.financingAmount),
  )
  const departureTenorOptions = getDepartureTenorOptions(form.destination)
  const resolvedDepartureTenor = isAllowedDepartureTenor(form.tenorMonths, form.destination)
    ? Number(form.tenorMonths)
    : getDefaultDepartureTenor(form.destination)
  const departureUjrahRate = getDepartureUjrahRate(form.destination)
  const departureRatePctLabel = `${Number((departureUjrahRate * 100).toFixed(2)).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`
  const fullCoverTenorOptions = getFullCoverTenorOptions(form.destination)
  const resolvedFullCoverTenor = isAllowedFullCoverTenor(form.tenorMonths, form.destination)
    ? Number(form.tenorMonths)
    : getDefaultFullCoverTenor(form.destination)
  const fullCoverRates = getFullCoverChargeRates(form.destination, resolvedFullCoverTenor)
  const requestedFinancingAmount = Number(form.financingAmount)
  const estimatedMonthlyUjrah =
    Number.isSafeInteger(requestedFinancingAmount) && requestedFinancingAmount > 0
      ? Math.round(requestedFinancingAmount * departureUjrahRate)
      : null
  const estimatedTotalUjrah =
    estimatedMonthlyUjrah === null ? null : estimatedMonthlyUjrah * resolvedDepartureTenor
  const estimatedAdminFee =
    Number.isSafeInteger(requestedFinancingAmount) && requestedFinancingAmount > 0
      ? Math.round(requestedFinancingAmount * 0.05)
      : null
  const estimatedCashDisbursed =
    estimatedAdminFee === null ? null : requestedFinancingAmount - estimatedAdminFee
  const estimatedFinancingTotal =
    estimatedTotalUjrah === null ? null : requestedFinancingAmount + estimatedTotalUjrah
  const estimatedMonthlyInstallment =
    estimatedFinancingTotal === null
      ? null
      : Math.round(estimatedFinancingTotal / resolvedDepartureTenor)
  const visibleSteps = applicationSteps.map((item) => item.step)
  const currentStep = Math.max(1, visibleSteps.indexOf(step) + 1)
  const toggleNeed = (need: string) =>
    set(
      'selectedNeeds',
      form.selectedNeeds.includes(need)
        ? form.selectedNeeds.filter((item) => item !== need)
        : [...form.selectedNeeds, need],
    )

  const ktpIndex = getKtpDocumentIndex(form.product)
  const ktpLabel =
    ktpIndex >= 0 ? (DOCUMENT_DEFINITIONS[form.product][ktpIndex]?.label ?? 'Scan KTP') : 'Scan KTP'

  const handleKtpChange = (file: File | undefined) => {
    if (!file) return
    setStep3Error('')
    if (!ACCEPTED_DOCUMENT_TYPES.includes(file.type as (typeof ACCEPTED_DOCUMENT_TYPES)[number])) {
      setKtpFile(null)
      setStep3Error('Gunakan berkas PDF, JPG, atau PNG untuk scan KTP.')
      return
    }
    if (file.size <= 0 || file.size > MAX_DOCUMENT_SIZE_BYTES) {
      setKtpFile(null)
      setStep3Error('Ukuran scan KTP maksimal 10 MB.')
      return
    }
    setKtpFile(file)
  }

  const submitAlumni = () => {
    setResult({})
    if (!isEligibleAlumni) {
      setResult({
        error:
          'Program Modal Usaha Alumni hanya tersedia bagi alumni yang telah melunasi program sebelumnya.',
      })
      return
    }
    if (alumniForm.businessName.trim().length < 2) {
      setResult({ error: 'Nama unit usaha wajib diisi.' })
      return
    }
    if (alumniForm.businessAddress.trim().length < 5) {
      setResult({ error: 'Alamat lokasi usaha wajib diisi lengkap.' })
      return
    }
    if (!alumniItemsValid) {
      setResult({
        error:
          'Lengkapi nama/jenis barang (min. 3 karakter), jumlah & satuan, spesifikasi/ukuran/merek, serta nama toko/penjual pihak ketiga (min. 3 karakter) untuk setiap item modal usaha.',
      })
      return
    }
    if (alumniPrincipalNum < 1_000_000 || alumniPrincipalNum > 100_000_000) {
      setResult({
        error: 'Nominal modal usaha harus antara Rp1.000.000 hingga Rp100.000.000.',
      })
      return
    }
    if (!alumniForm.understandsMurabahah || !alumniForm.acceptsDataProcessing) {
      setResult({
        error: 'Centang persetujuan Paket Akad Wakalah & Murabahah dan pemrosesan data.',
      })
      return
    }
    const composedSummary = alumniForm.items
      .map(
        (item) =>
          `${item.itemName.trim()}${item.quantity?.trim() ? ` (${item.quantity.trim()})` : ''}${item.supplierName?.trim() ? ` — ${item.supplierName.trim()}` : ''}`,
      )
      .join('; ')
    startTransition(async () => {
      try {
        const user = await ensureApplicantAccount()
        const idToken = await user.getIdToken()
        const response = await submitAlumniFinancingByUser(idToken, {
          businessName: alumniForm.businessName,
          businessSector: alumniForm.businessSector,
          businessAddress: alumniForm.businessAddress,
          businessCity: alumniForm.businessCity,
          businessProvince: alumniForm.businessProvince,
          businessDescription: alumniForm.businessDescription.trim() || composedSummary,
          itemProcurementPlan: alumniForm.items,
          requestedAmount: alumniPrincipalNum,
          downPaymentAmount: alumniDownPaymentNum,
          tenorMonths: alumniForm.tenorMonths,
          phone: alumniForm.phone,
          disbursementBankName: alumniForm.disbursementBankName,
          disbursementBankAccount: alumniForm.disbursementBankAccount,
          disbursementAccountHolder: alumniForm.disbursementAccountHolder,
          understandsMurabahah: alumniForm.understandsMurabahah,
          acceptsDataProcessing: alumniForm.acceptsDataProcessing,
        })
        if (response.ok) {
          sessionStorage.removeItem(APPLICATION_DRAFT_KEY)
          router.replace('/dashboard?applicationSubmitted=1')
        } else {
          setResult({ error: response.message })
        }
      } catch (error) {
        setResult({
          error:
            error instanceof Error && error.message
              ? error.message
              : 'Pengajuan belum dapat dikirim. Periksa koneksi lalu coba lagi.',
        })
      }
    })
  }

  const submit = () => {
    setResult({})
    const selectedBytes =
      Object.values(documentFiles).reduce((total, file) => total + (file?.size ?? 0), 0) +
      (ktpFile?.size ?? 0)
    if (selectedBytes > 60 * 1024 * 1024) {
      setResult({ error: 'Ukuran seluruh dokumen tidak boleh melebihi 60 MB.' })
      return
    }
    if (!form.applicantName.trim() || !form.lpkName.trim()) {
      setResult({ error: 'Lengkapi nama pemohon dan nama LPK sebelum mengirim.' })
      return
    }
    if (ktpIndex >= 0 && !ktpFile) {
      setResult({ error: `Dokumen ${ktpLabel} wajib diunggah.` })
      return
    }
    startTransition(async () => {
      let uploadToken = ''
      const uploaded: { index: number; fileId: string }[] = []
      try {
        const user = await ensureApplicantAccount()
        uploadToken = await user.getIdToken()
        for (const [index, document] of DOCUMENT_DEFINITIONS[form.product].entries()) {
          const file = index === ktpIndex ? ktpFile : documentFiles[document.label]
          if (!file) continue
          const result = await uploadToDrive({
            token: uploadToken,
            file,
            documentIndex: index,
            product: form.product,
            folderName: form.applicantName,
            lpkName: form.lpkName,
          })
          uploaded.push({ index, fileId: result.fileId })
        }
        const request = new FormData()
        request.set('application', JSON.stringify(form))
        request.set('uploads', JSON.stringify(uploaded))
        request.set('uploadToken', uploadToken)
        const response = await submitFinancingApplication(request)
        if (response.ok) {
          sessionStorage.removeItem(APPLICATION_DRAFT_KEY)
          router.replace('/dashboard?applicationSubmitted=1')
        } else {
          await discardDriveUploads(
            uploadToken,
            uploaded.map((item) => item.fileId),
          )
          setResult({ error: response.message })
        }
      } catch (error) {
        if (uploadToken && uploaded.length) {
          await discardDriveUploads(
            uploadToken,
            uploaded.map((item) => item.fileId),
          )
        }
        setResult({
          error:
            error instanceof Error && error.message
              ? error.message
              : 'Pengajuan belum dapat dikirim. Periksa koneksi lalu coba lagi.',
        })
      }
    })
  }

  return (
    <main className="app-canvas">
      <section
        className={`mobile-shell application-form ${step === 0 ? 'welcome-step' : step === 1 ? 'choice-step' : ''}`}
      >
        {step === 0 ? (
          <header className="welcome-hero">
            <OrbitMark label="VentureGo" />
            <div className="welcome-brand">
              <h1>Vworks Student Venture</h1>
              <span>by venturego.id</span>
            </div>
          </header>
        ) : (
          <header className="wizard-header">
            <div>
              <h1>Vworks Student Venture</h1>
              <span className="brand-caption">by venturego.id</span>
            </div>
          </header>
        )}

        <div className={`wizard-body ${step === 0 ? 'welcome-body' : ''}`}>
          {step > 0 && stepError && (
            <p className="error-message" role="alert">
              {stepError}
            </p>
          )}
          {step === 0 && (
            <div className="welcome-copy">
              <h2>Selamat datang!</h2>
              <p>
                Persiapkan perjalananmu bersama kami. Mulai pengajuan pembiayaan dengan langkah yang
                mudah dan terarah.
              </p>
              <div className="welcome-actions">
                <button
                  className="primary-button welcome-primary"
                  disabled={pendingSignIn !== ''}
                  onClick={() => signInAs('google')}
                  onPointerDown={triggerRipple}
                  type="button"
                >
                  <span className="google-badge" aria-hidden="true">
                    <GoogleIcon />
                  </span>
                  <span>
                    {pendingSignIn === 'google' ? 'Menghubungkan…' : 'Masuk dengan Google'}
                  </span>
                </button>
                <InstallAppButton />
              </div>
              {signInError && (
                <p className="error-message" role="alert">
                  {signInError}
                </p>
              )}
              <p className="welcome-note">
                Akun baru akan dibuat secara otomatis saat pertama kali masuk.
              </p>
              <p className="welcome-legal">
                Dengan masuk, kamu menyetujui <a href="/syarat-layanan">Syarat Layanan</a> dan{' '}
                <a href="/kebijakan-privasi">Kebijakan Privasi</a> VentureGo.
              </p>
            </div>
          )}

          {step === 1 && (
            <>
              <div className="intro intro-choice">
                <h2>Pilih pembiayaan yang sesuai</h2>
                <p>
                  Setiap tahap persiapan memiliki kebutuhan yang berbeda. Pilih opsi yang paling
                  sesuai dengan kondisi Anda saat ini.
                </p>
              </div>
              <button
                aria-pressed={wizardProduct === 'FULL_COVER'}
                className={`product-option ${wizardProduct === 'FULL_COVER' ? 'selected' : ''}`}
                onClick={() => {
                  setWizardProduct('FULL_COVER')
                  setForm((current) => ({
                    ...current,
                    product: 'FULL_COVER',
                    tenorMonths: String(getDefaultFullCoverTenor(current.destination)),
                  }))
                  setDocumentFiles({})
                }}
              >
                <span className="selection-box" aria-hidden="true">
                  {wizardProduct === 'FULL_COVER' && <span>✓</span>}
                </span>
                <span className="product-copy">
                  <span className="product-tag">Persiapan lengkap</span>
                  <strong>VSV Full Cover</strong>
                  <p>Pelatihan bahasa, keterampilan, dokumen, dan kebutuhan keberangkatan.</p>
                  <small>Cocok jika Anda baru memulai proses di LPK.</small>
                </span>
              </button>
              <button
                aria-pressed={wizardProduct === 'DEPARTURE_BRIDGING'}
                className={`product-option ${wizardProduct === 'DEPARTURE_BRIDGING' ? 'selected' : ''}`}
                onClick={() => {
                  setWizardProduct('DEPARTURE_BRIDGING')
                  setForm((current) => ({
                    ...current,
                    product: 'DEPARTURE_BRIDGING',
                    financingAmount: departureFinancingOptions.some(
                      (option) => option.amount === Number(current.financingAmount),
                    )
                      ? current.financingAmount
                      : String(getFinancingOptions(current.destination)[0].amount),
                    tenorMonths: isAllowedDepartureTenor(current.tenorMonths, current.destination)
                      ? current.tenorMonths
                      : String(getDefaultDepartureTenor(current.destination)),
                  }))
                  setDocumentFiles({})
                }}
              >
                <span className="selection-box" aria-hidden="true">
                  {wizardProduct === 'DEPARTURE_BRIDGING' && <span>✓</span>}
                </span>
                <span className="product-copy">
                  <span className="product-tag">Tahap akhir</span>
                  <strong>VSV Dana Keberangkatan</strong>
                  <p>Pembayaran LPK, dokumen akhir, dan uang saku keberangkatan.</p>
                  <small>Cocok jika pelatihan sudah selesai atau COE sedang diproses.</small>
                </span>
              </button>
              <button
                aria-disabled={!isEligibleAlumni}
                aria-pressed={isAlumniProduct}
                className={`product-option ${
                  isAlumniProduct
                    ? 'selected'
                    : isEligibleAlumni
                      ? ''
                      : 'cursor-not-allowed opacity-60'
                }`}
                disabled={!isEligibleAlumni}
                onClick={() => {
                  if (isEligibleAlumni) {
                    setStepError('')
                    setWizardProduct('ALUMNI_FINANCING')
                  }
                }}
                title={
                  isEligibleAlumni
                    ? 'Ajukan pembiayaan modal usaha produktif dengan data alumni Anda'
                    : 'Program ini hanya dapat diajukan oleh alumni yang telah melunasi program sebelumnya.'
                }
                type="button"
              >
                <span className="selection-box" aria-hidden="true">
                  {isAlumniProduct ? (
                    <span>✓</span>
                  ) : isEligibleAlumni ? null : (
                    <svg
                      className="size-3.5 text-slate-400"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      viewBox="0 0 24 24"
                    >
                      <rect height="11" rx="2" width="18" x="3" y="11" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  )}
                </span>
                <span className="product-copy">
                  <span className="product-tag">
                    {isEligibleAlumni ? 'Khusus Alumni · Tersedia' : 'Khusus Alumni (Lunas)'}
                  </span>
                  <strong>VSV Modal Usaha Alumni</strong>
                  <p>Jual beli barang modal usaha produktif dengan Akad Murabahah (2 tahap).</p>
                  <small>
                    {isEligibleAlumni
                      ? 'Data identitas & berkas dasar Anda disalin otomatis dari program sebelumnya.'
                      : 'Tersedia khusus bagi alumni setelah melunasi program pembiayaan sebelumnya.'}
                  </small>
                </span>
              </button>
            </>
          )}

          {step === 2 && isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>Profil usaha alumni</h2>
                <p>
                  Lengkapi data usaha produktif untuk pengadaan barang modal (Akad Wakalah &amp;
                  Murabahah).
                </p>
              </div>
              <div className="soft-note">
                Identitas diri, NIS
                {alumniPrefill?.studentNumber ? ` (${alumniPrefill.studentNumber})` : ''}, dan
                berkas dasar Anda disalin otomatis dari program alumni yang sudah lunas. Periksa
                kecocokan NIK, tanggal lahir, dan ejaan alamat KTP pada langkah berikutnya.
              </div>
              <label className="field">
                <span>Nama unit usaha (wajib)</span>
                <input
                  onChange={(e) => setAlumni('businessName', e.target.value)}
                  placeholder="Contoh: Peternakan Ayam Berkah"
                  value={alumniForm.businessName}
                />
              </label>
              <label className="field">
                <span>Sektor usaha (wajib)</span>
                <FormSelect
                  onChange={(value) => setAlumni('businessSector', value as AlumniBusinessSector)}
                  options={(
                    Object.entries(ALUMNI_BUSINESS_SECTOR_LABELS) as [
                      AlumniBusinessSector,
                      string,
                    ][]
                  ).map(([value, label]) => ({ value, label }))}
                  value={alumniForm.businessSector}
                />
              </label>
              <label className="field">
                <span>Alamat lokasi usaha (wajib — Desa/Jalan, Kecamatan)</span>
                <textarea
                  onChange={(e) => setAlumni('businessAddress', e.target.value)}
                  placeholder="Contoh: Jl. Merdeka No. 10, Desa Salatiga, Kecamatan Mandor"
                  rows={3}
                  value={alumniForm.businessAddress}
                />
              </label>
              <label className="field">
                <span>Kabupaten / Kota</span>
                <input
                  onChange={(e) => setAlumni('businessCity', e.target.value)}
                  placeholder="Contoh: Landak"
                  value={alumniForm.businessCity}
                />
              </label>
              <label className="field">
                <span>Provinsi</span>
                <input
                  onChange={(e) => setAlumni('businessProvince', e.target.value)}
                  placeholder="Contoh: Kalimantan Barat"
                  value={alumniForm.businessProvince}
                />
              </label>
            </>
          )}

          {step === 2 && !isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>
                  {isDeparture
                    ? 'Periksa kesiapan keberangkatan'
                    : 'Ceritakan kesiapan program Anda'}
                </h2>
                <p>
                  {isDeparture
                    ? 'Dana Keberangkatan ditujukan bagi siswa yang telah menyelesaikan sebagian besar proses pelatihan.'
                    : 'Informasi ini membantu VSV menyusun kebutuhan pelatihan dan pembiayaan persiapan Anda.'}
                </p>
              </div>
              <div className="choice-list">
                {(isDeparture
                  ? [
                      ['trainingCompleted', 'Pelatihan sudah selesai'],
                      ['placementPassed', 'Saya sudah lulus seleksi penempatan'],
                      ['hasPassport', 'Saya sudah memiliki paspor'],
                      ['hasWorkContract', 'Saya sudah memiliki kontrak kerja'],
                    ]
                  : [
                      ['trainingStarted', 'Pelatihan bahasa sudah dimulai'],
                      ['hasPassport', 'Saya sudah memiliki paspor'],
                      ['guardianApproval', 'Orang tua atau wali sudah menyetujui'],
                    ]
                ).map(([key, label]) => (
                  <label className="check-row" key={key}>
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(form[key as keyof ApplicationInput])}
                      onChange={(e) =>
                        set(key as keyof ApplicationInput, e.target.checked as never)
                      }
                    />
                  </label>
                ))}
              </div>
              {isDeparture ? (
                <>
                  <label className="field">
                    <span>Status COE</span>
                    <FormSelect
                      value={form.coeStatus}
                      onChange={(value) => set('coeStatus', value as ApplicationInput['coeStatus'])}
                      options={[
                        { value: 'NOT_STARTED', label: 'Belum diproses' },
                        { value: 'IN_PROGRESS', label: 'Sedang diproses' },
                        { value: 'ISSUED', label: 'Sudah terbit' },
                      ]}
                    />
                  </label>
                  <label className="field">
                    <span>Status visa</span>
                    <FormSelect
                      value={form.visaStatus}
                      onChange={(value) =>
                        set('visaStatus', value as ApplicationInput['visaStatus'])
                      }
                      options={[
                        { value: 'NOT_STARTED', label: 'Belum diproses' },
                        { value: 'IN_PROGRESS', label: 'Sedang diproses' },
                        { value: 'ISSUED', label: 'Sudah terbit' },
                      ]}
                    />
                  </label>
                </>
              ) : (
                <label className="field">
                  <span>Level bahasa Jepang saat ini</span>
                  <FormSelect
                    value={form.languageLevel}
                    onChange={(value) =>
                      set('languageLevel', value as ApplicationInput['languageLevel'])
                    }
                    options={[
                      { value: 'NOT_STARTED', label: 'Belum mulai' },
                      { value: 'BASIC_N5', label: 'N5 dasar' },
                      { value: 'N5', label: 'N5' },
                      { value: 'N4', label: 'N4' },
                      { value: 'N3_PLUS', label: 'N3 atau lebih tinggi' },
                    ]}
                  />
                </label>
              )}
              {isDeparture && !form.trainingCompleted && (
                <div className="soft-note">
                  Dana Keberangkatan biasanya diberikan setelah pelatihan selesai. Tim VSV akan
                  memeriksa kelayakan Anda.
                </div>
              )}
            </>
          )}

          {step === 3 && isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>Konfirmasi data diri alumni</h2>
                <p>
                  Data identitas dan berkas dasar otomatis disalin dari program Anda sebelumnya.
                </p>
              </div>
              {!alumniAuthChecked && (
                <div className="soft-note">Memeriksa data alumni dan kelengkapan akun…</div>
              )}
              <div className="review-list compact-review-list">
                <div>
                  <span>Nama lengkap</span>
                  <strong>{alumniPrefill?.applicantName || 'Sesuai data alumni'}</strong>
                </div>
                <div>
                  <span>Nomor Induk Siswa (NIS)</span>
                  <strong>{alumniPrefill?.studentNumber || '—'}</strong>
                </div>
                <div>
                  <span>No. KTP / NIK</span>
                  <strong>{alumniPrefill?.idCardNumber || 'Mengikuti arsip KTP'}</strong>
                </div>
                <div>
                  <span>Tempat, tanggal lahir</span>
                  <strong>
                    {alumniPrefill?.birthPlace || alumniPrefill?.birthDate
                      ? `${alumniPrefill.birthPlace || '—'}${alumniPrefill.birthDate ? `, ${formatIsoDateIndonesian(alumniPrefill.birthDate) || alumniPrefill.birthDate}` : ''}`
                      : 'Mengikuti arsip profil'}
                  </strong>
                </div>
                <div>
                  <span>Berkas otomatis tersalin</span>
                  <strong>
                    {alumniPrefill && alumniPrefill.copiedDocLabels.length > 0
                      ? alumniPrefill.copiedDocLabels.join(', ')
                      : 'Belum ada file di arsip lama (dapat diunggah di menu Unggah Berkas)'}
                  </strong>
                </div>
              </div>
              <label className="field mt-3">
                <span>Nomor WhatsApp aktif (wajib)</span>
                <input
                  inputMode="tel"
                  onChange={(e) => setAlumni('phone', e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  value={alumniForm.phone}
                />
                <small>Digunakan tim VentureGo untuk koordinasi verifikasi dan akad.</small>
              </label>
            </>
          )}

          {step === 3 && !isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>Data diri pemohon</h2>
                <p>Gunakan data yang sama dengan dokumen identitas resmi Anda.</p>
              </div>
              <div className="field">
                <span>{ktpLabel} (wajib)</span>
                <div className={`ktp-upload-row${ktpFile ? ' has-file' : ''}`}>
                  <div className="ktp-upload-preview">
                    {ktpFile ? (
                      <>
                        <strong title={ktpFile.name}>{ktpFile.name}</strong>
                        <small>
                          {(ktpFile.size / (1024 * 1024)).toFixed(2)} MB · dikirim bersama pengajuan
                        </small>
                      </>
                    ) : (
                      <small>PDF, JPG, atau PNG · maksimal 10 MB</small>
                    )}
                  </div>
                  <label className="ktp-upload-button">
                    <input
                      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      type="file"
                      onChange={(event) => {
                        handleKtpChange(event.target.files?.[0])
                        event.target.value = ''
                      }}
                    />
                    {ktpFile ? 'Ganti' : 'Unggah'}
                  </label>
                </div>
                <label className="field mt-3">
                  <span>NIK (Nomor Induk Kependudukan)</span>
                  <input
                    autoComplete="off"
                    inputMode="numeric"
                    maxLength={20}
                    onChange={(event) =>
                      set('idCardNumber', event.target.value.replace(/\D/g, '').slice(0, 20))
                    }
                    placeholder="Masukkan NIK sesuai KTP (opsional)"
                    value={form.idCardNumber}
                  />
                  <small>Isi sesuai KTP, maksimal 20 digit.</small>
                </label>
                {step3Error && (
                  <p className="error-message" role="alert">
                    {step3Error}
                  </p>
                )}
              </div>
              <label className="field">
                <span>Nama lengkap (wajib)</span>
                <input
                  value={form.applicantName}
                  onChange={(e) => set('applicantName', e.target.value)}
                  placeholder="Sesuai KTP"
                />
              </label>
              <label className="field">
                <span>Nama orang tua/wali</span>
                <input
                  value={form.guardianName}
                  onChange={(e) => set('guardianName', e.target.value)}
                  placeholder="Nama yang tercantum di bagian wali akad"
                  required
                />
              </label>
              <label className="field">
                <span>Nomor WhatsApp (wajib)</span>
                <input
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => set('phone', e.target.value)}
                  placeholder="08xxxxxxxxxx"
                />
              </label>
              <label className="field">
                <span>Agama</span>
                <FormSelect
                  value={form.religion}
                  onChange={(value) => set('religion', value as ApplicationInput['religion'])}
                  options={[
                    { value: 'ISLAM', label: 'Islam' },
                    { value: 'PROTESTANT', label: 'Kristen Protestan' },
                    { value: 'CATHOLIC', label: 'Katolik' },
                    { value: 'HINDU', label: 'Hindu' },
                    { value: 'BUDDHIST', label: 'Buddha' },
                    { value: 'CONFUCIAN', label: 'Konghucu' },
                  ]}
                />
              </label>
              <label className="field">
                <span>Tempat lahir (wajib)</span>
                <input
                  value={form.birthPlace}
                  onChange={(e) => set('birthPlace', e.target.value)}
                  placeholder="Kota / kabupaten"
                />
              </label>
              <div className="field">
                <span>Tanggal lahir (wajib)</span>
                <BirthDatePicker
                  value={form.birthDate}
                  onChange={(value) => set('birthDate', value)}
                />
              </div>
              <label className="field">
                <span>Jenis kelamin</span>
                <FormSelect
                  value={form.gender}
                  onChange={(value) => set('gender', value as ApplicationInput['gender'])}
                  options={[
                    { value: 'MALE', label: 'Laki-laki' },
                    { value: 'FEMALE', label: 'Perempuan' },
                  ]}
                />
              </label>
              <label className="field">
                <span>Alamat sesuai KTP</span>
                <textarea
                  value={form.idCardAddress}
                  onChange={(e) => {
                    const value = e.target.value
                    setForm((current) => ({
                      ...current,
                      idCardAddress: value,
                      ...(current.domicileSameAsIdCard ? { domicileAddress: value } : {}),
                    }))
                  }}
                  placeholder="Jl., RT, RW, Kel., Kec., Kab., Prov."
                  rows={4}
                />
              </label>
              <label className="switch-row">
                <span>
                  <strong>Alamat korespondensi sama dengan KTP</strong>
                  <small>
                    Aktifkan jika surat menyurat dikirim ke alamat yang sama dengan KTP.
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={form.domicileSameAsIdCard}
                  onChange={(e) => {
                    const same = e.target.checked
                    setForm((current) => ({
                      ...current,
                      domicileSameAsIdCard: same,
                      ...(same ? { domicileAddress: current.idCardAddress } : {}),
                    }))
                  }}
                />
              </label>
              <label className="field">
                <span>Alamat korespondensi (untuk surat menyurat)</span>
                <textarea
                  value={form.domicileSameAsIdCard ? form.idCardAddress : form.domicileAddress}
                  onChange={(e) => set('domicileAddress', e.target.value)}
                  placeholder={
                    form.domicileSameAsIdCard
                      ? 'Mengikuti alamat sesuai KTP'
                      : 'Jl., RT, RW, Kel., Kec., Kab., Prov.'
                  }
                  readOnly={form.domicileSameAsIdCard}
                  rows={4}
                />
              </label>
              <label className="field">
                <span>Kode pos alamat korespondensi</span>
                <input
                  inputMode="numeric"
                  maxLength={5}
                  value={form.domicilePostalCode}
                  onChange={(e) =>
                    set('domicilePostalCode', e.target.value.replace(/\D/g, '').slice(0, 5))
                  }
                  placeholder="Contoh: 56351"
                />
              </label>
            </>
          )}

          {step === 4 && isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>Objek barang modal &amp; skema Murabahah</h2>
                <p>
                  Sebutkan barang riil yang akan dibeli dari penjual/toko pihak ketiga beserta
                  perkiraan pagu dan tenor.
                </p>
              </div>
              <section className="space-y-4 border-y border-slate-200 py-4">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Daftar Objek Barang Modal yang Dibeli (Pasal 2)
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Dilarang membeli tanah atau aset yang sudah dimiliki sendiri (
                    <em>bay’ al-‘inah</em>).
                  </p>
                </div>

                <div className="divide-y divide-slate-200">
                  {alumniForm.items.map((item, idx) => (
                    <div
                      className={`space-y-3 ${idx > 0 ? 'pt-4' : ''} ${idx < alumniForm.items.length - 1 ? 'pb-4' : ''}`}
                      key={idx}
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-xs font-bold text-slate-700">
                          Barang ke-{idx + 1}
                        </span>
                        {alumniForm.items.length > 1 && (
                          <button
                            className="text-xs font-semibold text-rose-600 hover:underline"
                            onClick={() => removeAlumniItem(idx)}
                            type="button"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                      <label className="field">
                        <span>Nama / jenis barang modal (wajib)</span>
                        <input
                          onChange={(e) => updateAlumniItem(idx, 'itemName', e.target.value)}
                          placeholder="Contoh: Lahan perkebunan / Bibit sawit unggul"
                          value={item.itemName}
                        />
                        <small>Tulis objek spesifik yang dibeli, bukan nama usaha.</small>
                      </label>
                      <label className="field">
                        <span>Jumlah &amp; satuan (wajib)</span>
                        <input
                          onChange={(e) => updateAlumniItem(idx, 'quantity', e.target.value)}
                          placeholder="Contoh: 1 bidang (500 m²) / 150 batang"
                          value={item.quantity ?? ''}
                        />
                      </label>
                      <label className="field">
                        <span>Spesifikasi / merek / ukuran (wajib)</span>
                        <input
                          onChange={(e) => updateAlumniItem(idx, 'specification', e.target.value)}
                          placeholder="Contoh: Varietas Tenera / SKT atas nama penjual"
                          value={item.specification ?? ''}
                        />
                      </label>
                      <label className="field">
                        <span>Nama toko / penjual pihak ketiga (wajib)</span>
                        <input
                          onChange={(e) => updateAlumniItem(idx, 'supplierName', e.target.value)}
                          placeholder="Contoh: CV Penangkar Sejahtera"
                          value={item.supplierName ?? ''}
                        />
                        <small>Wajib pihak ketiga independen (bukan milik sendiri).</small>
                      </label>
                      <label className="field">
                        <span>Perkiraan harga perolehan sesuai nota (Rp)</span>
                        <div className="currency-input">
                          <span>Rp</span>
                          <input
                            inputMode="numeric"
                            onChange={(e) =>
                              updateAlumniItem(
                                idx,
                                'estimatedCost',
                                Number(e.target.value.replace(/\D/g, '')) || 0,
                              )
                            }
                            placeholder="10.000.000"
                            value={formatAmountInput(String(item.estimatedCost || ''))}
                          />
                        </div>
                      </label>
                    </div>
                  ))}
                </div>

                <div className="pt-1">
                  <button
                    className="w-full rounded-xl border border-dashed border-slate-300 bg-transparent px-3 py-2.5 text-xs font-bold text-[var(--primary)] transition hover:border-[var(--primary)] hover:bg-blue-50/40"
                    onClick={addAlumniItem}
                    type="button"
                  >
                    + Tambah Barang
                  </button>
                </div>
              </section>
              <label className="field mt-3">
                <span>Catatan usaha atau siklus arus kas / panen (opsional)</span>
                <textarea
                  onChange={(e) => setAlumni('businessDescription', e.target.value)}
                  placeholder="Contoh: Usaha perkebunan memiliki masa panen bertahap tiap 3 bulan"
                  rows={2}
                  value={alumniForm.businessDescription}
                />
              </label>
              <label className="field">
                <span>Total harga pengadaan semua barang (otomatis)</span>
                <div className="currency-input bg-slate-100/90 text-slate-700">
                  <span>Rp</span>
                  <input
                    className="cursor-not-allowed text-slate-700"
                    disabled
                    readOnly
                    value={formatAmountInput(String(alumniItemsTotalCost))}
                  />
                </div>
                <small>
                  Dihitung otomatis dari jumlah seluruh perkiraan harga perolehan barang modal di
                  atas dan tidak dapat diubah manual.
                </small>
              </label>
              <label className="field">
                <span>Pagu pembiayaan yang diajukan ke VentureGo (Rp1 juta – Rp100 juta)</span>
                <div className="currency-input">
                  <span>Rp</span>
                  <input
                    inputMode="numeric"
                    onChange={(e) => handleAlumniPaguChange(e.target.value)}
                    placeholder="10.000.000"
                    value={formatAmountInput(alumniForm.requestedAmount)}
                  />
                </div>
                <small>
                  Bawaan mengikuti total harga semua barang (ditransfer 100% tanpa potongan admin).
                  Ubah nominal bila hanya sebagian yang diajukan — uang muka akan menyesuaikan
                  otomatis.
                </small>
              </label>
              <label className="field">
                <span>Dana sendiri / uang muka pembeli — Urbun (opsional, Rp)</span>
                <div className="currency-input">
                  <span>Rp</span>
                  <input
                    inputMode="numeric"
                    onChange={(e) => handleAlumniDownPaymentChange(e.target.value)}
                    placeholder="0"
                    value={
                      alumniDownPaymentNum > 0
                        ? formatAmountInput(String(alumniDownPaymentNum))
                        : '0'
                    }
                  />
                </div>
                <small>
                  Otomatis 0 jika pagu sama dengan total harga semua barang. Saat uang muka diisi,
                  pagu pengajuan ke VentureGo langsung menyesuaikan (digabungkan pada Tahap I
                  Wakalah, tidak dikenai margin).
                </small>
              </label>
              <label className="field">
                <span>Rencana tenor angsuran (mulai setelah Berita Acara Ijab Kabul)</span>
                <FormSelect
                  onChange={(value) => setAlumni('tenorMonths', Number(value))}
                  options={[6, 12, 18, 24, 36].map((m) => ({
                    value: String(m),
                    label: `${m} Bulan (Tgl 25 bulan berikutnya pasca BA)`,
                  }))}
                  value={String(alumniForm.tenorMonths)}
                />
              </label>
              {alumniPrincipalNum > 0 && (
                <div className="finance-grid mt-3">
                  <div className="wide finance-highlight">
                    <span>Dana wakalah pengadaan VentureGo (100% porsi pembiayaan)</span>
                    <strong>{formatRupiah(alumniNetDisbursedEstimate)}</strong>
                    <small>
                      {alumniDownPaymentNum > 0
                        ? `Total objek ${formatRupiah(alumniTotalAssetCostEstimate)} = Urbun ${formatRupiah(alumniDownPaymentNum)} + Wakalah VentureGo ${formatRupiah(alumniNetDisbursedEstimate)}`
                        : 'Ditransfer penuh tanpa potongan biaya administrasi'}
                    </small>
                  </div>
                  {alumniDownPaymentNum > 0 && (
                    <>
                      <div>
                        <span>Total pagu harga objek (Nota maks.)</span>
                        <strong>{formatRupiah(alumniTotalAssetCostEstimate)}</strong>
                      </div>
                      <div>
                        <span>Uang muka pembeli (tanpa margin)</span>
                        <strong>{formatRupiah(alumniDownPaymentNum)}</strong>
                      </div>
                    </>
                  )}
                  <div>
                    <span>
                      Estimasi margin ({alumniMarginPctLabel} dari{' '}
                      {alumniDownPaymentNum > 0 ? 'porsi VentureGo' : 'pagu'})
                    </span>
                    <strong>{formatRupiah(alumniMarginEstimate)}</strong>
                  </div>
                  <div>
                    <span>Estimasi total kewajiban angsuran</span>
                    <strong>{formatRupiah(alumniTotalObligationEstimate)}</strong>
                  </div>
                  <div>
                    <span>Perkiraan angsuran per bulan</span>
                    <strong>{formatRupiah(alumniMonthlyInstallmentEstimate)}</strong>
                  </div>
                  <div>
                    <span>Rencana tenor</span>
                    <strong>{alumniForm.tenorMonths} bulan</strong>
                  </div>
                </div>
              )}
              <div className="soft-note mt-4 space-y-2">
                <p className="font-semibold text-slate-800">
                  Mengenal Paket Akad Wakalah &amp; Murabahah (2 Tahap)
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>
                    <strong>Tahap I (Wakalah):</strong> VentureGo mentransfer dana pengadaan 100%
                    tanpa potongan administrasi. Anda menyerahkan nota resmi &amp; foto barang dalam
                    7 hari kerja (dapat diperpanjang untuk luar daerah); sisa dana wajib
                    dikembalikan.
                  </li>
                  <li>
                    <strong>Tahap II (Qabdh &amp; Ijab Kabul):</strong> Jual beli Murabahah baru sah
                    terjadi saat Berita Acara Ijab Kabul ditandatangani dengan rumus{' '}
                    <strong>Total = Nota Riil + Margin</strong>. Sebelum BA, risiko barang berada
                    pada VentureGo (kecuali kelalaian wakil).
                  </li>
                  <li>
                    <strong>Angsuran &amp; Transparansi:</strong> Cicilan dimulai tanggal 25 bulan
                    berikutnya setelah BA Ijab Kabul (tersedia musyawarah <em>mu’sir</em> tanpa
                    denda serta opsi penyesuaian masa tenggang untuk sektor pertanian/musiman).
                    Bandingkan total kewajiban Rp
                    {alumniTotalObligationEstimate.toLocaleString('id-ID')} terhadap pagu barang Rp
                    {alumniPrincipalNum.toLocaleString('id-ID')} sebelum menyetujui secara sukarela.
                  </li>
                </ul>
              </div>
            </>
          )}

          {step === 4 && !isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>{isDeparture ? 'Rincian kebutuhan dana talang' : 'Rencana program Anda'}</h2>
                <p>
                  {isDeparture
                    ? 'Lengkapi waktu keberangkatan dan kewajiban yang masih perlu diselesaikan.'
                    : 'Lengkapi informasi program dan kebutuhan yang akan dibiayai.'}
                </p>
              </div>
              {isDeparture ? (
                <>
                  <label className="field">
                    <span>Nama LPK</span>
                    <input
                      value={form.lpkName}
                      onChange={(e) => set('lpkName', e.target.value)}
                      placeholder="Contoh: LPK Sakura"
                    />
                  </label>
                  <label className="field">
                    <span>Negara tujuan</span>
                    <FormSelect
                      value={form.destination}
                      onChange={(value) => {
                        const destination = value as ApplicationInput['destination']
                        if (destination === form.destination) return
                        setForm((current) => ({
                          ...current,
                          destination,
                          financingAmount: String(getFinancingOptions(destination)[0].amount),
                          tenorMonths: String(getDefaultDepartureTenor(destination)),
                        }))
                      }}
                      options={[
                        { value: 'JAPAN', label: 'Jepang', destination: 'JAPAN' },
                        { value: 'TURKEY', label: 'Turki', destination: 'TURKEY' },
                      ]}
                    />
                  </label>
                  <label className="field">
                    <span>Perkiraan tanggal keberangkatan</span>
                    <BirthDatePicker
                      mode="future"
                      value={form.estimatedDeparture}
                      onChange={(value) => set('estimatedDeparture', value)}
                    />
                  </label>
                  <label className="field">
                    <span>Sisa kewajiban kepada LPK</span>
                    <div className="currency-input">
                      <span>Rp</span>
                      <input
                        inputMode="numeric"
                        value={formatAmountInput(form.outstandingLPKAmount)}
                        onChange={(e) =>
                          set('outstandingLPKAmount', e.target.value.replace(/\D/g, ''))
                        }
                        placeholder="0"
                      />
                    </div>
                  </label>
                  <div className="need-section">
                    <label className="field">
                      <span>Nilai pembiayaan sebelum biaya jasa administrasi</span>
                      <FormSelect
                        value={hasValidDepartureFinancingAmount ? form.financingAmount : ''}
                        onChange={(value) => set('financingAmount', value)}
                        placeholder="Pilih nilai pembiayaan"
                        options={departureFinancingOptions.map((option) => ({
                          value: String(option.amount),
                          label: option.label,
                        }))}
                      />
                    </label>
                    <label className="field mt-3">
                      <span>Pilih tenor angsuran</span>
                      <FormSelect
                        value={String(resolvedDepartureTenor)}
                        onChange={(value) => set('tenorMonths', value)}
                        placeholder="Pilih tenor"
                        options={departureTenorOptions.map((months) => ({
                          value: String(months),
                          label: `${months} bulan`,
                        }))}
                      />
                      <small>
                        {form.destination === 'TURKEY'
                          ? 'Khusus tujuan Turki: tenor 4 atau 6 bulan dengan Ujrah 2,5%/bulan.'
                          : 'Tujuan Jepang: Ujrah 2,4%/bulan × tenor pilihan.'}
                      </small>
                    </label>
                    {estimatedMonthlyUjrah !== null &&
                      estimatedTotalUjrah !== null &&
                      estimatedAdminFee !== null &&
                      estimatedCashDisbursed !== null &&
                      estimatedFinancingTotal !== null &&
                      estimatedMonthlyInstallment !== null && (
                        <div className="finance-grid mt-3">
                          <div className="wide finance-highlight">
                            <span>Estimasi dana cair</span>
                            <strong>{formatRupiah(estimatedCashDisbursed)}</strong>
                            <small>Nilai pengajuan setelah dikurang jasa administrasi 5%</small>
                          </div>
                          <div>
                            <span>
                              Total Ujrah ({departureRatePctLabel}/bln × {resolvedDepartureTenor}{' '}
                              bln)
                            </span>
                            <strong>{formatRupiah(estimatedTotalUjrah)}</strong>
                          </div>
                          <div>
                            <span>Jasa administrasi (5%)</span>
                            <strong>{formatRupiah(estimatedAdminFee)}</strong>
                          </div>
                          <div className="finance-highlight">
                            <span>Total kewajiban (simulasi)</span>
                            <strong>{formatRupiah(estimatedFinancingTotal)}</strong>
                            <small>
                              Nilai pembiayaan + total Ujrah {resolvedDepartureTenor} bulan
                            </small>
                          </div>
                          <div className="finance-highlight finance-installment">
                            <span>Angsuran per bulan</span>
                            <strong>{formatRupiah(estimatedMonthlyInstallment)}</strong>
                            <small>
                              {resolvedDepartureTenor} kali angsuran (simulasi{' '}
                              {resolvedDepartureTenor} bulan), mulai dibayar ketika sudah bekerja
                            </small>
                          </div>
                        </div>
                      )}
                    <div className="soft-note space-y-2 mt-4">
                      <p className="font-semibold text-slate-800">
                        Mengenal akad Wakalah bil Ujrah
                      </p>
                      <ul className="list-disc space-y-1 pl-5">
                        <li>
                          Anda memberi kuasa kepada VentureGo sebagai wakil untuk membantu mengurus
                          kebutuhan keberangkatan yang disepakati.
                        </li>
                        <li>
                          Dana digunakan untuk kebutuhan yang disetujui; rincian dan bukti
                          pengeluaran diverifikasi sebelum akad final.
                        </li>
                        <li>
                          Ujrah adalah imbalan jasa yang besarannya dan cara pembayarannya harus
                          tercantum jelas dalam akad.
                        </li>
                        <li>
                          Simulasi dana cair, Ujrah, total kewajiban, dan angsuran di atas belum
                          menjadi ketentuan final sebelum diverifikasi dan disepakati.
                        </li>
                      </ul>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <label className="field">
                    <span>Nama Lembaga Pelatihan Kerja</span>
                    <input
                      value={form.lpkName}
                      onChange={(e) => set('lpkName', e.target.value)}
                      placeholder="Contoh: LPK Sakura"
                    />
                  </label>
                  <label className="field">
                    <span>Negara tujuan</span>
                    <FormSelect
                      value={form.destination}
                      onChange={(value) => {
                        const nextDestination = value as ApplicationInput['destination']
                        setForm((current) => ({
                          ...current,
                          destination: nextDestination,
                          tenorMonths: String(getDefaultFullCoverTenor(nextDestination)),
                        }))
                      }}
                      options={[
                        { value: 'JAPAN', label: 'Jepang', destination: 'JAPAN' },
                        { value: 'TURKEY', label: 'Turki', destination: 'TURKEY' },
                      ]}
                    />
                  </label>
                  <label className="field">
                    <span>Rencana tenor pelunasan</span>
                    <FormSelect
                      value={String(resolvedFullCoverTenor)}
                      onChange={(value) => set('tenorMonths', value)}
                      placeholder="Pilih rencana tenor"
                      options={fullCoverTenorOptions.map((months) => ({
                        value: String(months),
                        label: `${months} bulan`,
                      }))}
                    />
                    <small>
                      {form.destination === 'TURKEY'
                        ? `Khusus Turki (6/9/12 bulan): total imbal jasa ${Number((fullCoverRates.totalRate * 100).toFixed(1)).toLocaleString('id-ID')}% dari Nafaqah (Ujrah Wakalah 10% + Ju’alah penempatan ${Number((fullCoverRates.jualaRate * 100).toFixed(1)).toLocaleString('id-ID')}%).`
                        : 'Tujuan Jepang: Ujrah Wakalah 10% + Ju’alah 30% setelah COE terbit.'}
                    </small>
                  </label>
                  <label className="field">
                    <span>Perkiraan tanggal mulai</span>
                    <BirthDatePicker
                      futureLabel="tanggal mulai pelatihan"
                      mode="any"
                      value={formatIsoDateIndonesian(form.trainingStartDate)}
                      onChange={(value) =>
                        set('trainingStartDate', parseIndonesianDateToIso(value))
                      }
                    />
                  </label>
                  <div className="field-grid">
                    <label className="field">
                      <span>
                        Pelatihan tahap 1
                        <br />
                        (Pelatihan bahasa)
                      </span>
                      <div className="currency-input duration-input">
                        <input
                          inputMode="numeric"
                          min="1"
                          max="60"
                          required
                          value={form.languageTrainingMonths}
                          onChange={(e) =>
                            set('languageTrainingMonths', e.target.value.replace(/\D/g, ''))
                          }
                          placeholder="3"
                        />
                        <span>bulan</span>
                      </div>
                    </label>
                    <label className="field">
                      <span>
                        Pelatihan tahap 2
                        <br />
                        (Pelatihan keterampilan)
                      </span>
                      <div className="currency-input duration-input">
                        <input
                          inputMode="numeric"
                          min="1"
                          max="60"
                          required
                          value={form.skillTrainingMonths}
                          onChange={(e) =>
                            set('skillTrainingMonths', e.target.value.replace(/\D/g, ''))
                          }
                          placeholder="3"
                        />
                        <span>bulan</span>
                      </div>
                    </label>
                  </div>
                  <label className="field">
                    <span>Estimasi invoice/tagihan LPK untuk program ini</span>
                    <div className="currency-input">
                      <span>Rp</span>
                      <input
                        inputMode="numeric"
                        value={formatAmountInput(form.fullCoverInvoiceAmount)}
                        onChange={(event) =>
                          set('fullCoverInvoiceAmount', event.target.value.replace(/\D/g, ''))
                        }
                        placeholder="Masukkan sesuai invoice LPK"
                        required
                      />
                    </div>
                    <small>Nilai ini menjadi acuan awal verifikasi biaya oleh admin.</small>
                  </label>
                  <div className="need-section">
                    <strong>Kebutuhan yang diajukan</strong>
                    <div className="choice-list need-checkbox-list">
                      {FULL_COVER_NEEDS.map(([value, label]) => (
                        <label
                          className={`check-row need-checkbox-row ${
                            form.selectedNeeds.includes(value) ? 'selected' : ''
                          }`}
                          key={value}
                        >
                          <span>{label}</span>
                          <input
                            type="checkbox"
                            checked={form.selectedNeeds.includes(value)}
                            onChange={() => toggleNeed(value)}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {step === 5 && isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>Rekening pencairan dana usaha</h2>
                <p>
                  Masukkan rekening tujuan pencairan modal usaha (opsional, dapat dilengkapi nanti
                  sebelum pencairan).
                </p>
              </div>
              <section className="space-y-3">
                <label className="field">
                  <span>Nama bank</span>
                  <input
                    autoComplete="off"
                    maxLength={60}
                    onChange={(event) => setAlumni('disbursementBankName', event.target.value)}
                    placeholder="Contoh: BSI / BRI / BCA"
                    value={alumniForm.disbursementBankName}
                  />
                </label>
                <label className="field">
                  <span>Nomor rekening</span>
                  <input
                    autoComplete="off"
                    inputMode="numeric"
                    maxLength={30}
                    onChange={(event) =>
                      setAlumni(
                        'disbursementBankAccount',
                        event.target.value.replace(/\D/g, '').slice(0, 30),
                      )
                    }
                    placeholder="Masukkan 6–30 digit (opsional)"
                    value={alumniForm.disbursementBankAccount}
                  />
                </label>
                <label className="field">
                  <span>Nama pemilik rekening</span>
                  <input
                    autoComplete="off"
                    maxLength={120}
                    onChange={(event) => setAlumni('disbursementAccountHolder', event.target.value)}
                    placeholder="Sesuai buku rekening"
                    value={alumniForm.disbursementAccountHolder}
                  />
                </label>
              </section>
            </>
          )}

          {step === 5 && !isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>Informasi rekening</h2>
                <p>Masukkan rekening pribadi dan rekening LPK mitra yang diajukan.</p>
              </div>
              <section className="space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Rekening pribadi</h3>
                  <p className="mt-1 text-[11px] leading-4 text-slate-500">
                    Gunakan rekening atas nama Anda untuk keperluan pencatatan pengajuan.
                  </p>
                </div>
                <label className="field">
                  <span>Nama bank pribadi (wajib)</span>
                  <input
                    autoComplete="off"
                    maxLength={60}
                    value={form.personalBankName ?? ''}
                    onChange={(event) => set('personalBankName', event.target.value)}
                    placeholder="Contoh: BCA"
                  />
                </label>
                <label className="field">
                  <span>Nomor rekening pribadi (wajib)</span>
                  <input
                    autoComplete="off"
                    inputMode="numeric"
                    maxLength={30}
                    value={form.personalBankAccountNumber ?? ''}
                    onChange={(event) =>
                      set(
                        'personalBankAccountNumber',
                        event.target.value.replace(/\D/g, '').slice(0, 30),
                      )
                    }
                    placeholder="Masukkan 6–30 digit"
                  />
                </label>
                <label className="field">
                  <span>Nama pemilik rekening pribadi (wajib)</span>
                  <input
                    autoComplete="off"
                    maxLength={120}
                    value={form.personalBankAccountName ?? ''}
                    onChange={(event) => set('personalBankAccountName', event.target.value)}
                    placeholder="Sesuai buku rekening"
                  />
                </label>
              </section>
              <section className="space-y-3 border-t border-slate-200 pt-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Rekening LPK mitra</h3>
                  <p className="mt-1 text-[11px] leading-4 text-slate-500">
                    Pastikan informasi ini telah dikonfirmasi kepada LPK mitra.
                  </p>
                </div>
                <label className="field">
                  <span>Nama bank LPK (wajib)</span>
                  <input
                    autoComplete="off"
                    maxLength={60}
                    value={form.lpkBankName ?? ''}
                    onChange={(event) => set('lpkBankName', event.target.value)}
                    placeholder="Contoh: BRI"
                  />
                </label>
                <label className="field">
                  <span>Nomor rekening LPK (wajib)</span>
                  <input
                    autoComplete="off"
                    inputMode="numeric"
                    maxLength={30}
                    value={form.lpkBankAccountNumber ?? ''}
                    onChange={(event) =>
                      set(
                        'lpkBankAccountNumber',
                        event.target.value.replace(/\D/g, '').slice(0, 30),
                      )
                    }
                    placeholder="Masukkan 6–30 digit"
                  />
                </label>
                <label className="field">
                  <span>Nama pemilik rekening LPK (wajib)</span>
                  <input
                    autoComplete="off"
                    maxLength={120}
                    value={form.lpkBankAccountName ?? ''}
                    onChange={(event) => set('lpkBankAccountName', event.target.value)}
                    placeholder="Sesuai buku rekening LPK"
                  />
                </label>
              </section>
            </>
          )}

          {step === 6 && isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>Periksa pengajuan Modal Usaha Alumni</h2>
                <p>
                  Angka di bawah memakai pagu maksimal awal. Nilai final jual beli Murabahah akan
                  dihitung ulang sesuai total nota pembelian riil pada Berita Acara Ijab Kabul.
                </p>
              </div>
              <section className="summary-hero">
                <span>VSV Modal Usaha Alumni</span>
                <strong>Paket Akad Wakalah &amp; Murabahah</strong>
                <small>
                  Jual beli barang modal usaha riil dari penjual pihak ketiga (2 tahap), khusus
                  alumni VentureGo yang telah melunasi program sebelumnya.
                </small>
              </section>
              <div className="review-list compact-review-list">
                <div>
                  <span>Nama pembeli (alumni)</span>
                  <strong>
                    {alumniPrefill?.applicantName || 'Sesuai data alumni'}
                    {alumniPrefill?.studentNumber ? ` · ${alumniPrefill.studentNumber}` : ''}
                  </strong>
                </div>
                <div>
                  <span>No. WhatsApp</span>
                  <strong>{alumniForm.phone || 'Belum diisi'}</strong>
                </div>
                <div>
                  <span>Unit usaha</span>
                  <strong>
                    {alumniForm.businessName || 'Belum diisi'} (
                    {ALUMNI_BUSINESS_SECTOR_LABELS[alumniForm.businessSector]})
                  </strong>
                </div>
                <div>
                  <span>Lokasi usaha</span>
                  <strong>
                    {[
                      alumniForm.businessAddress,
                      alumniForm.businessCity,
                      alumniForm.businessProvince,
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Belum diisi'}
                  </strong>
                </div>
                <div>
                  <span>Objek barang modal (Pasal 2)</span>
                  <strong>
                    {alumniForm.items
                      .map(
                        (item) =>
                          `${item.itemName || 'Barang'}${item.quantity ? ` (${item.quantity})` : ''}${item.specification ? ` · ${item.specification}` : ''}${item.supplierName ? ` · Penjual: ${item.supplierName}` : ''}`,
                      )
                      .join('; ')}
                  </strong>
                </div>
                {alumniForm.businessDescription && (
                  <div>
                    <span>Catatan usaha / arus kas</span>
                    <strong>{alumniForm.businessDescription}</strong>
                  </div>
                )}
                {alumniDownPaymentNum > 0 && (
                  <>
                    <div>
                      <span>Total pagu harga objek (Nota maks.)</span>
                      <strong>{formatRupiah(alumniTotalAssetCostEstimate)}</strong>
                    </div>
                    <div>
                      <span>Dana sendiri / uang muka (Urbun)</span>
                      <strong>{formatRupiah(alumniDownPaymentNum)}</strong>
                    </div>
                  </>
                )}
                <div className="finance-review-total">
                  <span>
                    {alumniDownPaymentNum > 0
                      ? 'Porsi dana wakalah VentureGo (100%)'
                      : 'Pagu dana wakalah barang (100%)'}
                  </span>
                  <strong>{formatRupiah(alumniNetDisbursedEstimate)}</strong>
                </div>
                <div>
                  <span>
                    Estimasi margin ({alumniMarginPctLabel} dari{' '}
                    {alumniDownPaymentNum > 0 ? 'porsi VentureGo' : 'pagu'})
                  </span>
                  <strong>{formatRupiah(alumniMarginEstimate)}</strong>
                </div>
                <div className="finance-review-total">
                  <span>Estimasi total harga Murabahah (pagu penuh)</span>
                  <strong>{formatRupiah(alumniTotalObligationEstimate)}</strong>
                </div>
                <div>
                  <span>Perkiraan angsuran per bulan</span>
                  <strong>{formatRupiah(alumniMonthlyInstallmentEstimate)}</strong>
                </div>
                <div>
                  <span>Tenor rencana</span>
                  <strong>
                    {alumniForm.tenorMonths} bulan (mulai tgl 25 bulan berikutnya pasca BA)
                  </strong>
                </div>
                {alumniForm.disbursementBankName && alumniForm.disbursementBankAccount && (
                  <div>
                    <span>Rekening wakalah pengadaan</span>
                    <strong>
                      {alumniForm.disbursementBankName} · {alumniForm.disbursementBankAccount} ·{' '}
                      {alumniForm.disbursementAccountHolder || alumniPrefill?.applicantName || ''}
                    </strong>
                  </div>
                )}
              </div>
              <div className="soft-note review-simulation-note">
                Data identitas dan berkas dasar disalin otomatis ke pengajuan baru ini tanpa
                menghapus status Alumni Anda. Dokumen usaha (Foto Usaha, RAB, Nota Pembelian, Buku
                Tabungan) dapat diunggah di menu Unggah Berkas.
              </div>
              <label className="consent">
                <input
                  checked={alumniForm.understandsMurabahah}
                  onChange={(e) => setAlumni('understandsMurabahah', e.target.checked)}
                  type="checkbox"
                />
                <span>
                  Saya memahami dan menyetujui secara sukarela (<em>’an taradhin</em>) bahwa program
                  ini menggunakan skema syariah <strong>Paket Akad Wakalah &amp; Murabahah</strong>{' '}
                  (jual beli barang modal riil dari penjual pihak ketiga dengan harga pokok sesuai
                  nota ditambah margin tetap yang disepakati, termasuk penyelesaian sengketa sesuai
                  ketentuan akad).
                </span>
              </label>
              <label className="consent">
                <input
                  checked={alumniForm.acceptsDataProcessing}
                  onChange={(e) => setAlumni('acceptsDataProcessing', e.target.checked)}
                  type="checkbox"
                />
                <span>
                  Saya menyatakan data usaha yang saya berikan benar dan menyetujui pemrosesan data
                  oleh tim VentureGo.
                </span>
              </label>
              {result.error && <p className="error-message">{result.error}</p>}
            </>
          )}

          {step === 6 && !isAlumniProduct && (
            <>
              <div className="intro intro-choice">
                <h2>
                  {isDeparture ? 'Periksa kebutuhan keberangkatan' : 'Periksa rencana Full Cover'}
                </h2>
                <p>Nominal final mengikuti verifikasi kebutuhan dan akad yang Anda setujui.</p>
              </div>
              <section className="summary-hero">
                <span>{isDeparture ? 'VSV Dana Keberangkatan' : 'VSV Full Cover'}</span>
                <strong>Wakalah bil Ujrah</strong>
                <small>
                  Anda memberi kuasa kepada VSV untuk mengurus dan membayarkan kebutuhan yang
                  disepakati.
                </small>
              </section>
              <div className="review-list compact-review-list">
                <div>
                  <span>Nama</span>
                  <strong>{form.applicantName || 'Belum diisi'}</strong>
                </div>
                <div>
                  <span>LPK</span>
                  <strong>{form.lpkName || 'Belum diisi'}</strong>
                </div>
                <div>
                  <span>Rekening pribadi</span>
                  <strong>
                    {form.personalBankName ?? ''} · {form.personalBankAccountNumber ?? ''} ·{' '}
                    {form.personalBankAccountName ?? ''}
                  </strong>
                </div>
                <div>
                  <span>Rekening LPK</span>
                  <strong>
                    {form.lpkBankName ?? ''} · {form.lpkBankAccountNumber ?? ''} ·{' '}
                    {form.lpkBankAccountName ?? ''}
                  </strong>
                </div>
                <div>
                  <span>Tujuan</span>
                  <strong>{form.destination === 'JAPAN' ? 'Jepang' : 'Turki'}</strong>
                </div>
                {!isDeparture && (
                  <>
                    <div>
                      <span>Estimasi invoice/tagihan LPK</span>
                      <strong>
                        {form.fullCoverInvoiceAmount
                          ? formatRupiah(Number(form.fullCoverInvoiceAmount))
                          : 'Belum diisi'}
                      </strong>
                    </div>
                    <div>
                      <span>Rencana tenor pelunasan</span>
                      <strong>{resolvedFullCoverTenor} bulan</strong>
                    </div>
                  </>
                )}
                {isDeparture && (
                  <>
                    <div>
                      <span>Nominal diajukan</span>
                      <strong>
                        {requestedFinancingAmount > 0
                          ? formatRupiah(requestedFinancingAmount)
                          : 'Belum diisi'}
                      </strong>
                    </div>
                    <div>
                      <span>Tenor pilihan</span>
                      <strong>
                        {resolvedDepartureTenor} bulan ({departureRatePctLabel}/bln)
                      </strong>
                    </div>
                    <div>
                      <span>Estimasi dana cair (setelah admin 5%)</span>
                      <strong>
                        {estimatedCashDisbursed !== null
                          ? formatRupiah(estimatedCashDisbursed)
                          : 'Belum diisi'}
                      </strong>
                    </div>
                    {estimatedMonthlyUjrah !== null &&
                      estimatedTotalUjrah !== null &&
                      estimatedAdminFee !== null &&
                      estimatedCashDisbursed !== null &&
                      estimatedFinancingTotal !== null &&
                      estimatedMonthlyInstallment !== null && (
                        <>
                          <div>
                            <span>Total Ujrah</span>
                            <strong>{formatRupiah(estimatedTotalUjrah)}</strong>
                          </div>
                          <div>
                            <span>Jasa administrasi (5%)</span>
                            <strong>{formatRupiah(estimatedAdminFee)}</strong>
                          </div>
                          <div className="finance-review-total">
                            <span>Total kewajiban (simulasi)</span>
                            <strong>{formatRupiah(estimatedFinancingTotal)}</strong>
                          </div>
                          <div className="finance-review-total">
                            <span>Angsuran per bulan</span>
                            <strong>{formatRupiah(estimatedMonthlyInstallment)}</strong>
                          </div>
                        </>
                      )}
                  </>
                )}
                <div>
                  <span>Tempat, tanggal lahir</span>
                  <strong>
                    {`${form.birthPlace || 'Belum diisi'}${form.birthDate ? `, ${form.birthDate}` : ''}`}
                  </strong>
                </div>
                {!isDeparture && (
                  <div className="review-needs-list">
                    <span>Kebutuhan yang diajukan</span>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] leading-4 text-slate-700">
                      {FULL_COVER_NEEDS.filter(([value]) => form.selectedNeeds.includes(value)).map(
                        ([value, label]) => (
                          <li key={value}>{label}</li>
                        ),
                      )}
                    </ul>
                  </div>
                )}
              </div>
              {!isDeparture && (
                <div className="soft-note mt-3 space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Rincian biaya Full Cover</h3>
                    <p className="mt-1">
                      Tim VentureGo akan mengisi dan memverifikasi nilainya sebelum akad disepakati.
                    </p>
                  </div>
                  <div className="border-t border-slate-200 pt-3">
                    <h4 className="text-xs font-bold text-slate-800">Komponen akad</h4>
                    <ul className="mt-2 space-y-2">
                      <li>
                        <strong>Nafaqah</strong> — biaya nyata untuk kebutuhan yang disetujui,
                        didukung bukti pengeluaran.
                      </li>
                      <li>
                        <strong>Ujrah</strong> — imbalan jasa yang besar dan cara pembayarannya
                        dicantumkan dalam akad.
                      </li>
                      <li>
                        <strong>Ju&apos;alah</strong> — untuk Jepang berlaku jika COE atas nama Anda
                        terbit; negara lain perlu dikonfirmasi dalam akad final.
                      </li>
                    </ul>
                  </div>
                  <div className="border-t border-slate-200 pt-3">
                    <h4 className="text-xs font-bold text-slate-800">Pengelolaan dana</h4>
                    <p className="mt-1">
                      VentureGo bertindak sebagai wakil terbatas untuk kebutuhan yang disetujui.
                      Dokumen administrasi digunakan untuk verifikasi, bukan sebagai jaminan.
                    </p>
                  </div>
                  <div className="border-t border-slate-200 pt-3">
                    <h4 className="text-xs font-bold text-slate-800">
                      Pembayaran dan perlindungan
                    </h4>
                    <ul className="mt-2 space-y-2">
                      <li>
                        Total, tenor, angsuran, dan waktu mulai pembayaran ditetapkan dalam akad
                        final. Untuk Jepang, contoh jadwal dimulai pada bulan setelah keberangkatan;
                        tanggal pastinya mengikuti akad.
                      </li>
                      <li>
                        Jika COE tidak terbit atau pengajuan dihentikan, perhitungan mengikuti akad
                        final dan biaya aktual yang dapat dibuktikan. Tidak ada biaya komitmen
                        otomatis.
                      </li>
                      <li>
                        Contoh akad mencantumkan total tetap setelah ditandatangani, pelunasan
                        dipercepat tanpa penalti, dan biaya penagihan sebatas biaya aktual yang
                        terbukti. Ketentuan yang berlaku harus tertulis dalam akad final.
                      </li>
                    </ul>
                  </div>
                </div>
              )}
              {isDeparture && (
                <div className="soft-note review-simulation-note">
                  Nilai dana cair, total Ujrah, total kewajiban, dan angsuran di atas hanya
                  simulasi. Rincian final menunggu verifikasi admin dan LPK mitra.
                </div>
              )}
              <label className="consent">
                <input
                  type="checkbox"
                  checked={form.understandsWakalah}
                  onChange={(e) => set('understandsWakalah', e.target.checked)}
                />
                <span>
                  {isDeparture
                    ? 'Saya memahami bahwa total kewajiban terdiri dari pengeluaran riil (Nafaqah) dan Ujrah jasa VSV.'
                    : form.destination === 'JAPAN'
                      ? 'Saya memahami bahwa Nafaqah dan Ujrah akan diverifikasi serta Ju’alah hanya berlaku jika COE terbit; rincian final akan dicantumkan dalam akad.'
                      : 'Saya memahami bahwa Nafaqah, Ujrah, dan ketentuan Ju’alah untuk negara tujuan akan dikonfirmasi serta dicantumkan dalam akad final.'}
                </span>
              </label>
              <label className="consent">
                <input
                  type="checkbox"
                  checked={form.acceptsDataProcessing}
                  onChange={(e) => set('acceptsDataProcessing', e.target.checked)}
                />
                <span>
                  Saya menyetujui pemrosesan data pengajuan dan verifikasi rekening yang saya
                  cantumkan.
                </span>
              </label>
              {result.error && <p className="error-message">{result.error}</p>}
            </>
          )}
        </div>

        {step > 0 && step < 7 && (
          <footer className="wizard-footer">
            <div
              className="step-dots"
              aria-label={`Langkah ${currentStep} dari ${visibleSteps.length}`}
            >
              {applicationSteps.map(({ step: visibleStep }, index) => (
                <span
                  className={`step-item ${visibleStep === step ? 'active' : visibleStep < step ? 'completed' : ''}`}
                  aria-current={visibleStep === step ? 'step' : undefined}
                  key={visibleStep}
                >
                  <span className="step-number">{index + 1}</span>
                </span>
              ))}
            </div>
            {step === 1 ? (
              <Link className="back-button" href="/dashboard">
                Kembali
              </Link>
            ) : (
              <button
                className="back-button"
                onClick={() => {
                  setStepError('')
                  setStep3Error('')
                  setResult({})
                  setStep(step - 1)
                }}
                type="button"
              >
                Kembali
              </button>
            )}
            <button
              className="primary-button"
              disabled={isPending || (isAlumniProduct && step >= 2 && !alumniAuthChecked)}
              onClick={() => {
                setStepError('')
                if (isAlumniProduct) {
                  if (step === 1 && !isEligibleAlumni) {
                    setStepError(
                      'Program Modal Usaha Alumni hanya tersedia bagi alumni yang telah melunasi program sebelumnya.',
                    )
                    return
                  }
                  if (step === 2) {
                    if (alumniForm.businessName.trim().length < 2) {
                      setStepError('Nama unit usaha wajib diisi (minimal 2 karakter).')
                      return
                    }
                    if (alumniForm.businessAddress.trim().length < 5) {
                      setStepError('Alamat lokasi usaha wajib diisi lengkap.')
                      return
                    }
                  }
                  if (step === 3) {
                    const cleanPhone = alumniForm.phone.trim()
                    if (!cleanPhone) {
                      setStepError('Nomor WhatsApp aktif wajib diisi.')
                      return
                    }
                    if (!/^([+]?62|0)[0-9]{8,14}$/.test(cleanPhone.replace(/[\s-]/g, ''))) {
                      setStepError(
                        'Masukkan nomor WhatsApp Indonesia yang valid, misalnya 08xxxxxxxxxx.',
                      )
                      return
                    }
                  }
                  if (step === 4) {
                    if (!alumniItemsValid) {
                      setStepError(
                        'Lengkapi nama barang dan nama toko/penjual pihak ketiga untuk setiap objek barang modal.',
                      )
                      return
                    }
                    if (alumniPrincipalNum < 1_000_000 || alumniPrincipalNum > 100_000_000) {
                      setStepError(
                        'Nominal pagu modal usaha harus antara Rp1.000.000 hingga Rp100.000.000.',
                      )
                      return
                    }
                  }
                  if (step === 5 && alumniForm.disbursementBankAccount.trim()) {
                    if (!/^\d{6,30}$/.test(alumniForm.disbursementBankAccount.trim())) {
                      setStepError('Nomor rekening harus terdiri dari 6 sampai 30 digit.')
                      return
                    }
                    if (!alumniForm.disbursementBankName.trim()) {
                      setStepError('Lengkapi nama bank jika mengisi nomor rekening.')
                      return
                    }
                  }
                  if (step === 6) {
                    if (!alumniForm.understandsMurabahah || !alumniForm.acceptsDataProcessing) {
                      setStepError(
                        'Centang persetujuan Paket Akad Wakalah & Murabahah dan pemrosesan data.',
                      )
                      return
                    }
                    submitAlumni()
                    return
                  }
                  setStepError('')
                  setStep(step + 1)
                  return
                }
                if (step === 6) {
                  if (
                    !form.personalBankName?.trim() ||
                    !form.personalBankAccountName?.trim() ||
                    !/^\d{6,30}$/.test(form.personalBankAccountNumber ?? '') ||
                    !form.lpkBankName?.trim() ||
                    !form.lpkBankAccountName?.trim() ||
                    !/^\d{6,30}$/.test(form.lpkBankAccountNumber ?? '')
                  ) {
                    setStepError('Lengkapi kembali informasi rekening pribadi dan LPK.')
                    setStep(5)
                    return
                  }
                  if (!form.understandsWakalah || !form.acceptsDataProcessing) {
                    setStepError('Centang persetujuan akad dan pemrosesan data sebelum mengirim.')
                    return
                  }
                  submit()
                  return
                }
                if (step === 2 && isDeparture && !form.trainingCompleted) {
                  setStepError('Program Dana Keberangkatan mensyaratkan pelatihan sudah selesai.')
                  return
                }
                if (step === 3) {
                  const missing = [
                    ['Nama lengkap', form.applicantName.trim()],
                    ['Nama orang tua/wali', form.guardianName.trim()],
                    ['Nomor WhatsApp', form.phone.trim()],
                    ['Tempat lahir', form.birthPlace.trim()],
                    ['Tanggal lahir', form.birthDate.trim()],
                    ['Alamat sesuai KTP', form.idCardAddress.trim()],
                    [
                      'Alamat korespondensi',
                      (form.domicileSameAsIdCard
                        ? form.idCardAddress
                        : form.domicileAddress
                      ).trim(),
                    ],
                  ]
                    .filter(([, value]) => !value)
                    .map(([label]) => label)
                  if (missing.length) {
                    setStepError(`Lengkapi data berikut: ${missing.join(', ')}.`)
                    return
                  }
                  if (!/^([+]?62|0)[0-9]{8,14}$/.test(form.phone.replace(/[\s-]/g, ''))) {
                    setStepError(
                      'Masukkan nomor WhatsApp Indonesia yang valid, misalnya 08xxxxxxxxxx.',
                    )
                    return
                  }
                  if (!isIndonesianDate(form.birthDate)) {
                    setStepError(
                      'Isi tanggal lahir dengan tanggal yang valid, misalnya 12 Februari 2000.',
                    )
                    return
                  }
                  if (ktpIndex >= 0 && !ktpFile) {
                    setStep3Error('Scan KTP wajib diunggah sebelum melanjutkan.')
                    setStepError('Unggah scan KTP untuk melanjutkan.')
                    return
                  }
                  setStep3Error('')
                }
                if (step === 4) {
                  if (!form.lpkName.trim()) {
                    setStepError('Isi nama LPK terlebih dahulu.')
                    return
                  }
                  if (isDeparture && !hasValidDepartureFinancingAmount) {
                    setStepError('Pilih nilai pembiayaan yang sesuai dengan negara tujuan.')
                    return
                  }
                  if (
                    !isDeparture &&
                    (!form.fullCoverInvoiceAmount || Number(form.fullCoverInvoiceAmount) <= 0)
                  ) {
                    setStepError('Isi estimasi invoice/tagihan LPK dengan nominal yang valid.')
                    return
                  }
                  if (
                    !isDeparture &&
                    ![form.languageTrainingMonths, form.skillTrainingMonths].every(
                      (value) =>
                        /^\d{1,2}$/.test(value) && Number(value) >= 1 && Number(value) <= 60,
                    )
                  ) {
                    setStepError(
                      'Isi durasi pelatihan bahasa dan keterampilan antara 1 sampai 60 bulan.',
                    )
                    return
                  }
                }
                if (step === 5) {
                  const missing = [
                    ['nama bank pribadi', form.personalBankName?.trim() ?? ''],
                    ['nama pemilik rekening pribadi', form.personalBankAccountName?.trim() ?? ''],
                    ['nama bank LPK', form.lpkBankName?.trim() ?? ''],
                    ['nama pemilik rekening LPK', form.lpkBankAccountName?.trim() ?? ''],
                  ]
                    .filter(([, value]) => !value)
                    .map(([label]) => label)
                  if (missing.length) {
                    setStepError(`Lengkapi ${missing.join(', ')}.`)
                    return
                  }
                  if (!/^\d{6,30}$/.test(form.personalBankAccountNumber ?? '')) {
                    setStepError('Nomor rekening pribadi harus terdiri dari 6 sampai 30 digit.')
                    return
                  }
                  if (!/^\d{6,30}$/.test(form.lpkBankAccountNumber ?? '')) {
                    setStepError('Nomor rekening LPK harus terdiri dari 6 sampai 30 digit.')
                    return
                  }
                }
                setStep3Error('')
                setStep(step + 1)
              }}
            >
              {isPending ? 'Mengirim…' : step === 6 ? 'Kirim pengajuan' : 'Lanjut'}
            </button>
          </footer>
        )}
      </section>
      {(pendingSignIn !== '' || redirecting || isPending) && (
        <RocketLoader
          className={isPending ? 'rocket-loader--submission' : ''}
          message={
            redirecting
              ? 'Menyiapkan akunmu…'
              : isPending
                ? 'Mengirim pengajuan… Mohon tunggu.'
                : 'Menghubungkan ke Google…'
          }
        />
      )}
    </main>
  )
}
