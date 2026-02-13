'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { uploadAndTrainDocument } from '@/lib/ragKnowledgeBase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  Send,
  Plus,
  MessageSquare,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Upload,
  FileText,
  ChevronDown,
  ChevronUp,
  Search,
  Sparkles,
  CheckCircle2,
  Star,
  DollarSign,
  Zap,
  Package,
  ArrowRight,
  AlertCircle,
  Trash2,
} from 'lucide-react'

const AGENT_ID = '698ef53bea89cf6fabb9dfc0'
const RAG_ID = '698ef5287049059138daf6ca'

const THEME_VARS = {
  '--background': '160 35% 96%',
  '--foreground': '160 35% 8%',
  '--card': '160 30% 99%',
  '--card-foreground': '160 35% 8%',
  '--primary': '160 85% 35%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '160 30% 93%',
  '--secondary-foreground': '160 35% 12%',
  '--accent': '45 95% 50%',
  '--accent-foreground': '160 35% 8%',
  '--muted': '160 25% 90%',
  '--muted-foreground': '160 25% 40%',
  '--border': '160 28% 88%',
  '--input': '160 25% 85%',
  '--ring': '160 85% 35%',
  '--destructive': '0 84% 60%',
  '--radius': '0.875rem',
  '--sidebar-background': '160 35% 97%',
  '--sidebar-border': '160 28% 90%',
  '--sidebar-primary': '160 85% 35%',
} as React.CSSProperties

// --- Types ---

interface ProductItem {
  name?: string
  features?: string[]
  pricing?: string
  reason?: string
}

interface AgentResponseData {
  response?: string
  products?: ProductItem[]
  has_comparison?: boolean
  follow_up_suggestions?: string[]
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  data?: AgentResponseData
  timestamp: number
}

interface Conversation {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
}

// --- Sample Data ---

const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: 'sample-1',
    title: 'Best plan for small teams',
    messages: [
      {
        id: 's1-m1',
        role: 'user',
        content: 'What is the best plan for a small team of 5 people?',
        timestamp: Date.now() - 3600000,
      },
      {
        id: 's1-m2',
        role: 'assistant',
        content: '',
        data: {
          response: 'Based on your team size of 5 people, I recommend looking at our **Team Starter** and **Business Growth** plans. Both offer excellent value for small teams, but they differ in feature depth and scalability.',
          products: [
            {
              name: 'Team Starter',
              features: ['Up to 10 users', 'Core collaboration tools', '5GB storage per user', 'Email support'],
              pricing: '$12/user/month',
              reason: 'Perfect entry point for small teams. Covers all essential collaboration needs without overwhelming complexity.',
            },
            {
              name: 'Business Growth',
              features: ['Up to 50 users', 'Advanced analytics', '25GB storage per user', 'Priority support', 'API access'],
              pricing: '$24/user/month',
              reason: 'Ideal if your team plans to grow soon. Includes analytics and API access for custom integrations.',
            },
          ],
          has_comparison: true,
          follow_up_suggestions: [
            'What integrations does Business Growth support?',
            'Can I start with Starter and upgrade later?',
            'Do you offer annual billing discounts?',
          ],
        },
        timestamp: Date.now() - 3550000,
      },
    ],
    createdAt: Date.now() - 3600000,
    updatedAt: Date.now() - 3550000,
  },
  {
    id: 'sample-2',
    title: 'Enterprise solutions',
    messages: [
      {
        id: 's2-m1',
        role: 'user',
        content: 'Show me enterprise solutions with SSO support',
        timestamp: Date.now() - 7200000,
      },
      {
        id: 's2-m2',
        role: 'assistant',
        content: '',
        data: {
          response: 'Our **Enterprise** plan includes comprehensive SSO support along with advanced security and compliance features. Here is what it offers:',
          products: [
            {
              name: 'Enterprise Suite',
              features: ['Unlimited users', 'SSO / SAML / SCIM', 'Dedicated account manager', 'Custom SLA', '99.99% uptime guarantee', 'Advanced audit logs'],
              pricing: 'Custom pricing',
              reason: 'Full-featured enterprise solution with the SSO and security compliance your organization needs.',
            },
          ],
          has_comparison: false,
          follow_up_suggestions: [
            'Can I schedule a demo?',
            'What compliance certifications do you have?',
            'How does onboarding work for enterprises?',
          ],
        },
        timestamp: Date.now() - 7150000,
      },
    ],
    createdAt: Date.now() - 7200000,
    updatedAt: Date.now() - 7150000,
  },
]

const SUGGESTED_PROMPTS = [
  { text: 'Help me find the right plan', icon: Search },
  { text: 'Compare your services', icon: Zap },
  { text: "What's best for small teams?", icon: Star },
  { text: 'Show me enterprise solutions', icon: Package },
]

// --- Helpers ---

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).substring(2) + Date.now().toString(36)
}

function formatTime(timestamp: number): string {
  const d = new Date(timestamp)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays}d ago`
  return d.toLocaleDateString()
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

function parseAgentResponse(apiResult: Record<string, unknown>): AgentResponseData | null {
  try {
    console.log('[ProductAdvisor] Raw API result:', JSON.stringify(apiResult, null, 2))

    // Helper: check if an object looks like our schema response
    const looksLikeSchema = (obj: any): obj is AgentResponseData => {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false
      return (
        typeof obj.response === 'string' ||
        Array.isArray(obj.products) ||
        typeof obj.has_comparison === 'boolean' ||
        Array.isArray(obj.follow_up_suggestions)
      )
    }

    // Helper: try to parse a string as JSON
    const tryParse = (str: string): any => {
      try {
        return JSON.parse(str)
      } catch {
        return null
      }
    }

    // Helper: recursively search for schema data in nested objects
    const extractSchemaData = (data: any, depth: number): AgentResponseData | null => {
      if (depth > 6) return null
      if (!data) return null

      // If it's a string, try to parse it
      if (typeof data === 'string') {
        const trimmed = data.trim()
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          const parsed = tryParse(trimmed)
          if (parsed) return extractSchemaData(parsed, depth + 1)
        }
        // Plain text response
        if (trimmed.length > 0) return { response: trimmed }
        return null
      }

      if (typeof data !== 'object' || Array.isArray(data)) return null

      // Direct match: object has our schema fields
      if (looksLikeSchema(data)) {
        return {
          response: typeof data.response === 'string' ? data.response : '',
          products: Array.isArray(data.products) ? data.products : [],
          has_comparison: data.has_comparison === true,
          follow_up_suggestions: Array.isArray(data.follow_up_suggestions) ? data.follow_up_suggestions : [],
        }
      }

      // Check common wrapper keys in priority order
      const keysToCheck = ['result', 'data', 'response', 'output', 'message', 'text', 'content']
      for (const key of keysToCheck) {
        if (key in data && data[key] != null) {
          const nested = extractSchemaData(data[key], depth + 1)
          if (nested && (nested.response || (nested.products && nested.products.length > 0))) {
            return nested
          }
        }
      }

      // If the object has a 'text' or 'message' string field, treat as plain text
      if (typeof data.text === 'string' && data.text.trim()) {
        return { response: data.text }
      }
      if (typeof data.message === 'string' && data.message.trim()) {
        return { response: data.message }
      }

      return null
    }

    const result = extractSchemaData(apiResult, 0)
    console.log('[ProductAdvisor] Parsed response data:', JSON.stringify(result, null, 2))
    return result
  } catch (err) {
    console.error('[ProductAdvisor] Parse error:', err)
    return null
  }
}

// --- Sub-components ---

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-4 py-3">
      <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '0ms' }} />
      <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '150ms' }} />
      <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '300ms' }} />
    </div>
  )
}

function ProductCard({ product }: { product: ProductItem }) {
  const features = Array.isArray(product?.features) ? product.features : []
  return (
    <Card className="border border-border/60 bg-white/70 backdrop-blur-md shadow-md hover:shadow-lg transition-all duration-300">
      <CardHeader className="pb-3 pt-4 px-4">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base font-semibold text-foreground flex items-center gap-2">
            <Package className="w-4 h-4 text-primary flex-shrink-0" />
            {product?.name ?? 'Product'}
          </CardTitle>
          {product?.pricing && (
            <Badge className="bg-primary/10 text-primary border-primary/20 text-xs font-medium whitespace-nowrap flex items-center gap-1">
              <DollarSign className="w-3 h-3" />
              {product.pricing}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4 space-y-3">
        {features.length > 0 && (
          <ul className="space-y-1.5">
            {features.map((feat, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm text-foreground/80">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary mt-0.5 flex-shrink-0" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        )}
        {product?.reason && (
          <div className="bg-secondary/60 rounded-lg px-3 py-2 border border-border/40">
            <p className="text-xs text-muted-foreground font-medium mb-0.5 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Why recommended
            </p>
            <p className="text-sm text-foreground/80 leading-relaxed">{product.reason}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ComparisonTable({ products }: { products: ProductItem[] }) {
  if (!Array.isArray(products) || products.length < 2) return null
  const allFeatures = new Set<string>()
  products.forEach((p) => {
    if (Array.isArray(p?.features)) {
      p.features.forEach((f) => allFeatures.add(f))
    }
  })
  const featureList = Array.from(allFeatures)

  return (
    <div className="overflow-x-auto mt-3">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="bg-secondary/50">
            <th className="text-left p-2.5 font-semibold text-foreground/80 border-b border-border/60 rounded-tl-lg">Feature</th>
            {products.map((p, i) => (
              <th key={i} className="text-center p-2.5 font-semibold text-foreground border-b border-border/60">
                {p?.name ?? `Product ${i + 1}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-border/40">
            <td className="p-2.5 font-medium text-muted-foreground">Pricing</td>
            {products.map((p, i) => (
              <td key={i} className="p-2.5 text-center">
                <Badge variant="secondary" className="text-xs">{p?.pricing ?? 'N/A'}</Badge>
              </td>
            ))}
          </tr>
          {featureList.map((feat, fi) => (
            <tr key={fi} className="border-b border-border/30">
              <td className="p-2.5 text-foreground/70">{feat}</td>
              {products.map((p, pi) => {
                const hasFeature = Array.isArray(p?.features) && p.features.includes(feat)
                return (
                  <td key={pi} className="p-2.5 text-center">
                    {hasFeature ? (
                      <CheckCircle2 className="w-4 h-4 text-primary mx-auto" />
                    ) : (
                      <span className="text-muted-foreground/40">--</span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function FollowUpChips({ suggestions, onSelect }: { suggestions: string[]; onSelect: (s: string) => void }) {
  if (!Array.isArray(suggestions) || suggestions.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2 mt-3">
      {suggestions.map((s, i) => (
        <button
          key={i}
          onClick={() => onSelect(s)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border border-primary/20 bg-primary/5 text-primary hover:bg-primary/10 hover:border-primary/40 transition-all duration-200"
        >
          <ArrowRight className="w-3 h-3" />
          {s}
        </button>
      ))}
    </div>
  )
}

function AssistantMessage({ msg, onFollowUp }: { msg: ChatMessage; onFollowUp: (s: string) => void }) {
  const data = msg.data
  const responseText = data?.response || msg.content || ''
  const products = Array.isArray(data?.products) ? data.products.filter((p): p is ProductItem => !!p) : []
  const hasComparison = data?.has_comparison === true
  const followUps = Array.isArray(data?.follow_up_suggestions) ? data.follow_up_suggestions.filter((s): s is string => typeof s === 'string' && s.length > 0) : []

  // Always show something - if no text and no products, show content
  const showText = responseText.trim().length > 0
  const hasAnyContent = showText || products.length > 0

  return (
    <div className="flex gap-3 max-w-[90%]">
      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-1">
        <Sparkles className="w-4 h-4 text-primary" />
      </div>
      <div className="space-y-3 flex-1 min-w-0">
        {showText && (
          <div className="bg-white/70 backdrop-blur-md border border-border/50 rounded-2xl rounded-tl-md px-4 py-3 shadow-sm">
            {renderMarkdown(responseText)}
          </div>
        )}
        {!hasAnyContent && (
          <div className="bg-white/70 backdrop-blur-md border border-border/50 rounded-2xl rounded-tl-md px-4 py-3 shadow-sm">
            <p className="text-sm text-muted-foreground">Response received but could not be displayed. Check console for details.</p>
          </div>
        )}
        {products.length > 0 && (
          <div className={products.length === 1 ? 'max-w-md' : 'grid grid-cols-1 md:grid-cols-2 gap-3'}>
            {products.map((product, idx) => (
              <ProductCard key={idx} product={product} />
            ))}
          </div>
        )}
        {hasComparison && products.length >= 2 && (
          <Card className="border border-border/50 bg-white/70 backdrop-blur-md shadow-sm overflow-hidden">
            <CardHeader className="pb-2 pt-3 px-4">
              <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground/80">
                <Zap className="w-4 h-4 text-primary" />
                Side-by-Side Comparison
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <ComparisonTable products={products} />
            </CardContent>
          </Card>
        )}
        <FollowUpChips suggestions={followUps} onSelect={onFollowUp} />
        <span className="text-[10px] text-muted-foreground/60 pl-1">{formatTime(msg.timestamp)}</span>
      </div>
    </div>
  )
}

function UserMessage({ msg }: { msg: ChatMessage }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[75%] space-y-1">
        <div className="bg-primary text-primary-foreground rounded-2xl rounded-tr-md px-4 py-3 shadow-sm">
          <p className="text-sm leading-relaxed">{msg.content}</p>
        </div>
        <span className="text-[10px] text-muted-foreground/60 block text-right pr-1">{formatTime(msg.timestamp)}</span>
      </div>
    </div>
  )
}

function WelcomeScreen({ onSelectPrompt }: { onSelectPrompt: (text: string) => void }) {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="text-center max-w-lg space-y-6">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-2">
          <Sparkles className="w-8 h-8 text-primary" />
        </div>
        <div>
          <h2 className="text-2xl font-semibold text-foreground tracking-tight">Welcome to Product Advisor</h2>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            I help you discover the right products and services for your needs. Tell me about your requirements and I will provide personalized recommendations.
          </p>
        </div>
        <Separator className="max-w-xs mx-auto" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {SUGGESTED_PROMPTS.map((prompt, i) => {
            const Icon = prompt.icon
            return (
              <button
                key={i}
                onClick={() => onSelectPrompt(prompt.text)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl border border-border/60 bg-white/60 backdrop-blur-sm text-left text-sm text-foreground/80 hover:bg-primary/5 hover:border-primary/30 hover:text-foreground transition-all duration-200 group"
              >
                <Icon className="w-4 h-4 text-primary/70 group-hover:text-primary flex-shrink-0" />
                <span>{prompt.text}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// --- Main Page ---

export default function Page() {
  // IDs
  const userIdRef = useRef<string>('')
  const [sessionId, setSessionId] = useState<string>('')

  // Chat state
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // UI state
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [sidebarSearch, setSidebarSearch] = useState('')
  const [sampleData, setSampleData] = useState(false)
  const [kbOpen, setKbOpen] = useState(false)
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Initialize IDs and load from localStorage
  useEffect(() => {
    userIdRef.current = generateId()
    setSessionId(generateId())
    try {
      const saved = localStorage.getItem('product-advisor-conversations')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          setConversations(parsed)
        }
      }
    } catch {
      // ignore
    }
  }, [])

  // Save to localStorage
  useEffect(() => {
    if (conversations.length > 0) {
      try {
        localStorage.setItem('product-advisor-conversations', JSON.stringify(conversations))
      } catch {
        // ignore
      }
    }
  }, [conversations])

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [conversations, activeConvId, isLoading])

  const activeConversation = sampleData
    ? SAMPLE_CONVERSATIONS.find((c) => c.id === activeConvId) ?? null
    : conversations.find((c) => c.id === activeConvId) ?? null

  const displayConversations = sampleData ? SAMPLE_CONVERSATIONS : conversations
  const filteredConversations = displayConversations.filter((c) =>
    sidebarSearch ? c.title.toLowerCase().includes(sidebarSearch.toLowerCase()) : true
  )

  const startNewChat = useCallback(() => {
    const newSession = generateId()
    setSessionId(newSession)
    setActiveConvId(null)
    setInputValue('')
    setError(null)
  }, [])

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || isLoading) return
      if (sampleData) return

      setError(null)
      setInputValue('')

      const userMsg: ChatMessage = {
        id: generateId(),
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
      }

      let currentConvId = activeConvId

      if (!currentConvId) {
        const newConv: Conversation = {
          id: generateId(),
          title: trimmed.length > 50 ? trimmed.slice(0, 47) + '...' : trimmed,
          messages: [userMsg],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }
        currentConvId = newConv.id
        setConversations((prev) => [newConv, ...prev])
        setActiveConvId(newConv.id)
      } else {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === currentConvId
              ? { ...c, messages: [...c.messages, userMsg], updatedAt: Date.now() }
              : c
          )
        )
      }

      setIsLoading(true)
      setActiveAgentId(AGENT_ID)

      try {
        const result = await callAIAgent(trimmed, AGENT_ID, {
          user_id: userIdRef.current,
          session_id: sessionId,
        })

        let data: AgentResponseData | null = null
        let fallbackText = ''

        console.log('[ProductAdvisor] Full callAIAgent result:', JSON.stringify(result, null, 2))

        if (result?.success && result?.response) {
          // Also try parsing raw_response directly as it may have the cleanest data
          let rawParsed: AgentResponseData | null = null
          if (result.raw_response && typeof result.raw_response === 'string') {
            try {
              const rawJson = JSON.parse(result.raw_response)
              console.log('[ProductAdvisor] Parsed raw_response:', JSON.stringify(rawJson, null, 2))
              // The raw response from Lyzr is typically { response: "json string" }
              if (rawJson?.response && typeof rawJson.response === 'string') {
                try {
                  const innerParsed = JSON.parse(rawJson.response)
                  if (innerParsed && typeof innerParsed === 'object') {
                    rawParsed = {
                      response: innerParsed.response || '',
                      products: Array.isArray(innerParsed.products) ? innerParsed.products : [],
                      has_comparison: innerParsed.has_comparison === true,
                      follow_up_suggestions: Array.isArray(innerParsed.follow_up_suggestions) ? innerParsed.follow_up_suggestions : [],
                    }
                  }
                } catch {
                  // inner response is not JSON, it's plain text
                  rawParsed = { response: rawJson.response, products: [], has_comparison: false, follow_up_suggestions: [] }
                }
              } else if (rawJson?.response && typeof rawJson.response === 'object') {
                const r = rawJson.response
                rawParsed = {
                  response: r.response || '',
                  products: Array.isArray(r.products) ? r.products : [],
                  has_comparison: r.has_comparison === true,
                  follow_up_suggestions: Array.isArray(r.follow_up_suggestions) ? r.follow_up_suggestions : [],
                }
              }
            } catch {
              console.log('[ProductAdvisor] raw_response is not valid JSON')
            }
          }

          // Try normalized response parsing first
          data = parseAgentResponse(result.response as unknown as Record<string, unknown>)

          // If normalized parsing failed or returned empty, use raw_response parsing
          if ((!data || (!data.response && (!data.products || data.products.length === 0))) && rawParsed) {
            console.log('[ProductAdvisor] Using raw_response parsed data instead')
            data = rawParsed
          }

          if (!data || (!data.response && (!data.products || data.products.length === 0))) {
            // Try multiple fallback paths for text extraction
            const resp = result.response as any
            fallbackText =
              resp?.message ||
              resp?.result?.response ||
              resp?.result?.text ||
              resp?.result?.message ||
              resp?.result?.answer ||
              resp?.result?.content ||
              (typeof resp?.result === 'string' ? resp.result : '') ||
              'I received your message but could not parse the response.'

            // If we got fallback text but data was empty, create data with the text
            if (fallbackText && (!data || !data.response)) {
              data = { response: fallbackText, products: [], has_comparison: false, follow_up_suggestions: [] }
            }
          }
        } else {
          fallbackText = result?.error || result?.response?.message || 'Something went wrong. Please try again.'
        }

        const finalContent = data?.response || fallbackText || 'No response received.'

        const assistantMsg: ChatMessage = {
          id: generateId(),
          role: 'assistant',
          content: finalContent,
          data: data ?? undefined,
          timestamp: Date.now(),
        }

        const finalConvId = currentConvId
        setConversations((prev) =>
          prev.map((c) =>
            c.id === finalConvId
              ? { ...c, messages: [...c.messages, assistantMsg], updatedAt: Date.now() }
              : c
          )
        )
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'An unexpected error occurred.'
        setError(errMsg)
      } finally {
        setIsLoading(false)
        setActiveAgentId(null)
      }
    },
    [activeConvId, isLoading, sessionId, sampleData]
  )

  const handleFollowUp = useCallback(
    (suggestion: string) => {
      if (sampleData) return
      setInputValue(suggestion)
      sendMessage(suggestion)
    },
    [sendMessage, sampleData]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        sendMessage(inputValue)
      }
    },
    [inputValue, sendMessage]
  )

  const handleFileUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      setIsUploading(true)
      setUploadStatus(null)
      try {
        const result = await uploadAndTrainDocument(RAG_ID, file)
        if (result.success) {
          setUploadStatus(`Uploaded "${file.name}" successfully.`)
        } else {
          setUploadStatus(result.error ?? 'Upload failed.')
        }
      } catch (err) {
        setUploadStatus(err instanceof Error ? err.message : 'Upload error.')
      } finally {
        setIsUploading(false)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
      }
    },
    []
  )

  const deleteConversation = useCallback(
    (convId: string, e: React.MouseEvent) => {
      e.stopPropagation()
      if (sampleData) return
      setConversations((prev) => prev.filter((c) => c.id !== convId))
      if (activeConvId === convId) {
        setActiveConvId(null)
      }
    },
    [activeConvId, sampleData]
  )

  const messages = activeConversation?.messages ?? []

  return (
    <div style={{ ...THEME_VARS, background: 'linear-gradient(135deg, hsl(160 40% 94%) 0%, hsl(180 35% 93%) 30%, hsl(160 35% 95%) 60%, hsl(140 40% 94%) 100%)' }} className="h-screen flex overflow-hidden">
      {/* Sidebar */}
      <div
        className={`${sidebarOpen ? 'w-72' : 'w-0'} transition-all duration-300 flex-shrink-0 overflow-hidden border-r border-border/50`}
        style={{ background: 'hsl(160 35% 97%)' }}
      >
        <div className="w-72 h-full flex flex-col">
          {/* Sidebar Header */}
          <div className="p-4 flex items-center justify-between border-b border-border/40">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-primary" />
              </div>
              <span className="font-semibold text-sm text-foreground tracking-tight">Product Advisor</span>
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSidebarOpen(false)}>
              <PanelLeftClose className="w-4 h-4" />
            </Button>
          </div>

          {/* New Chat + Sample Toggle */}
          <div className="p-3 space-y-3">
            <Button
              onClick={startNewChat}
              className="w-full justify-start gap-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl h-9 text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              New Chat
            </Button>
            <div className="flex items-center justify-between px-1">
              <span className="text-xs text-muted-foreground font-medium">Sample Data</span>
              <Switch checked={sampleData} onCheckedChange={setSampleData} />
            </div>
          </div>

          <Separator className="mx-3" />

          {/* Search */}
          <div className="px-3 pt-3 pb-1">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/60" />
              <Input
                placeholder="Search chats..."
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                className="pl-8 h-8 text-xs bg-white/50 border-border/40 rounded-lg"
              />
            </div>
          </div>

          {/* Conversation List */}
          <ScrollArea className="flex-1 px-2 py-2">
            <div className="space-y-0.5">
              {filteredConversations.length === 0 && (
                <p className="text-xs text-muted-foreground/60 text-center py-8">
                  {sidebarSearch ? 'No matching chats' : 'No conversations yet'}
                </p>
              )}
              {filteredConversations.map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => setActiveConvId(conv.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all duration-150 group ${activeConvId === conv.id ? 'bg-primary/10 text-foreground' : 'hover:bg-white/60 text-foreground/70'}`}
                >
                  <MessageSquare className={`w-3.5 h-3.5 flex-shrink-0 ${activeConvId === conv.id ? 'text-primary' : 'text-muted-foreground/50'}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{conv.title}</p>
                    <p className="text-[10px] text-muted-foreground/60 mt-0.5">{formatTime(conv.updatedAt)}</p>
                  </div>
                  {!sampleData && (
                    <button
                      onClick={(e) => deleteConversation(conv.id, e)}
                      className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-destructive/10"
                    >
                      <Trash2 className="w-3 h-3 text-destructive/60" />
                    </button>
                  )}
                </button>
              ))}
            </div>
          </ScrollArea>

          {/* Knowledge Base Upload */}
          <div className="border-t border-border/40">
            <Collapsible open={kbOpen} onOpenChange={setKbOpen}>
              <CollapsibleTrigger className="w-full flex items-center justify-between px-4 py-3 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
                <span className="flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5" />
                  Manage Knowledge Base
                </span>
                {kbOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="px-4 pb-4 space-y-2">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-border/60 rounded-xl p-4 text-center cursor-pointer hover:border-primary/40 hover:bg-primary/5 transition-all duration-200"
                  >
                    {isUploading ? (
                      <div className="flex flex-col items-center gap-1.5">
                        <Loader2 className="w-5 h-5 text-primary animate-spin" />
                        <span className="text-xs text-muted-foreground">Uploading...</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5">
                        <Upload className="w-5 h-5 text-muted-foreground/60" />
                        <span className="text-xs text-muted-foreground">Upload PDF, DOCX, or TXT</span>
                      </div>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  {uploadStatus && (
                    <p className={`text-xs px-2 py-1.5 rounded-lg ${uploadStatus.includes('success') ? 'text-primary bg-primary/5' : 'text-destructive bg-destructive/5'}`}>
                      {uploadStatus}
                    </p>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>

          {/* Agent Info */}
          <div className="px-4 pb-4 pt-1">
            <div className="bg-white/50 border border-border/40 rounded-xl p-3 space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60">Powered By</p>
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${activeAgentId === AGENT_ID ? 'bg-amber-400 animate-pulse' : 'bg-primary'}`} />
                <span className="text-xs text-foreground/80 font-medium">Product Recommendation Agent</span>
              </div>
              <p className="text-[10px] text-muted-foreground/50">Personalized product discovery</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="h-14 border-b border-border/40 flex items-center px-4 gap-3 bg-white/40 backdrop-blur-md flex-shrink-0">
          {!sidebarOpen && (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSidebarOpen(true)}>
              <PanelLeftOpen className="w-4 h-4" />
            </Button>
          )}
          <div className="flex items-center gap-2.5 flex-1">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-foreground tracking-tight leading-tight">Product Advisor</h1>
              <p className="text-[10px] text-muted-foreground leading-tight">AI-powered product recommendations</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={startNewChat}>
            <Plus className="w-4 h-4" />
          </Button>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-hidden">
          {messages.length === 0 && !activeConvId ? (
            <WelcomeScreen
              onSelectPrompt={(text) => {
                setInputValue(text)
                sendMessage(text)
              }}
            />
          ) : (
            <ScrollArea className="h-full">
              <div className="max-w-3xl mx-auto p-4 space-y-5 pb-4">
                {messages.map((msg) =>
                  msg.role === 'user' ? (
                    <UserMessage key={msg.id} msg={msg} />
                  ) : (
                    <AssistantMessage key={msg.id} msg={msg} onFollowUp={handleFollowUp} />
                  )
                )}
                {isLoading && (
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Sparkles className="w-4 h-4 text-primary" />
                    </div>
                    <div className="bg-white/70 backdrop-blur-md border border-border/50 rounded-2xl rounded-tl-md px-4 py-2 shadow-sm">
                      <TypingIndicator />
                    </div>
                  </div>
                )}
                {error && (
                  <div className="flex gap-3 max-w-[90%]">
                    <div className="w-8 h-8 rounded-full bg-destructive/10 flex items-center justify-center flex-shrink-0">
                      <AlertCircle className="w-4 h-4 text-destructive" />
                    </div>
                    <div className="bg-destructive/5 border border-destructive/20 rounded-2xl rounded-tl-md px-4 py-3">
                      <p className="text-sm text-destructive">{error}</p>
                      <button
                        onClick={() => setError(null)}
                        className="text-xs text-destructive/60 hover:text-destructive mt-1 underline"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>
          )}
        </div>

        {/* Input Area */}
        <div className="border-t border-border/40 bg-white/40 backdrop-blur-md p-4 flex-shrink-0">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <Input
                  ref={inputRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Describe what you are looking for..."
                  disabled={isLoading || sampleData}
                  className="pr-4 h-11 bg-white/70 border-border/50 rounded-xl text-sm placeholder:text-muted-foreground/50 focus-visible:ring-primary/30"
                />
              </div>
              <Button
                onClick={() => sendMessage(inputValue)}
                disabled={!inputValue.trim() || isLoading || sampleData}
                className="h-11 w-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 flex-shrink-0"
                size="icon"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </Button>
            </div>
            {sampleData && (
              <p className="text-[10px] text-muted-foreground/60 text-center mt-2">
                Sample mode active -- toggle off to send messages
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
