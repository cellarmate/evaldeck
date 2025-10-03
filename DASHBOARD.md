# 🟣 EvalDeck Dashboard

**The world's most vibey purple dark mode evaluation dashboard**

## 🎨 Design Philosophy

We built a dashboard that **product owners actually want to use**. Not another boring grey admin panel - this is a modern, beautiful, purple-on-dark experience that makes AI evaluation feel premium.

### Design Principles

1. **Purple Everywhere** - Violet/purple gradient theme with glowing accents
2. **Information Hierarchy** - Failures first, clear visual status indicators
3. **Drill-Down Flow** - Overview → Scenario List → Detailed Analysis
4. **Zero Friction** - Search, filter, and navigate with speed
5. **PM-Friendly** - Non-technical users can understand results instantly

## ✨ Features

### 🎯 Overview Cards

Four key metrics at the top:
- **Total Scenarios** - How many tests ran
- **Pass Rate** - Percentage with color coding (green ≥80%, yellow ≥50%, red <50%)
- **Failures** - Count of failed scenarios
- **Duration** - Total execution time

Each card:
- Gradient background with hover shimmer effect
- Glow on active cards
- Trend indicators (up/down arrows)
- Color-coded by metric type

### 🔍 Scenario List (Left Panel)

**Search & Filter**
- Instant search by scenario ID
- Filter tabs: All / Failed / Passed
- Failed scenarios appear first automatically

**Scenario Cards**
- Status icon (✓ green / ✗ red)
- Scenario ID and suite tag
- Issue count for failures
- Duration in milliseconds
- Hover effects with purple highlight

**Visual States**
- Selected: Purple background glow
- Hover: Subtle purple overlay
- Failed: Red accent indicators
- Passed: Green check marks

### 📊 Detail Pane (Right Panel)

#### Tab 1: Summary

**Status Header**
- Large PASSED/FAILED badge
- Scenario metadata (suite, model, duration)
- Color-coded status (green/red)

**Validations List**
- Each validator shown as a card
- Green/red borders for pass/fail
- Detailed error messages
- Expandable details

**Judge Justification**
- Overall LLM judge verdict
- Purple highlighted box
- Full explanation text

#### Tab 2: Conversation

**Turn-by-Turn Timeline**
- User messages: Blue bubbles with "U" avatar
- Assistant messages: Purple bubbles with "A" avatar
- Tool calls: Amber cards with ⚡ icon and JSON args
- Judge verdict chips: Green ✓ / Red ✗ for each turn

**Visual Flow**
- Clear separation between turns
- Nested tool calls under assistant replies
- Inline verdict chips showing pass/fail
- Scrollable timeline for long conversations

#### Tab 3: Expectations

**Per-Turn Analysis**
- Expected behavior text
- Judge notes and reasoning
- Visual indicators: dots for tool calls & expectations
- Overall satisfaction status

**Color Coding**
- Green: Requirement met
- Red: Requirement failed
- Clear success/failure at a glance

#### Tab 4: Artifacts

**Download Options**
- Scenario result JSON
- Conversation trace
- Judge output
- One-click downloads

### 🚨 Failure Breakdown

When failures occur, a special banner appears:
- Red-bordered alert box
- Chips showing failure types and counts
- Example: "tool-presence: 3" | "judge: 2"
- Helps triage issues quickly

### 🎨 Visual Design Elements

**Color Palette**
```css
Primary Purple: #a855f7 (violet-500)
Dark Purple: #7e22ce (violet-700)
Deep Purple: #6b21a8 (violet-800)
Background: #0f172a → #1e1b4b gradient
Accents: Pink (#ec4899) and Blue (#3b82f6)
```

**Effects**
- Gradient backgrounds everywhere
- Backdrop blur for depth
- Glow effects on important elements
- Shimmer animation on hover
- Smooth transitions (200-300ms)

**Typography**
- Inter for UI text (clean, modern)
- JetBrains Mono for code/JSON
- Bold headings with gradient text
- Subtle text shadows for readability

**Borders & Spacing**
- Rounded corners (8-16px)
- Purple borders with opacity
- Generous padding for breathability
- Card-based layout system

## 🎯 User Flows

### Flow 1: Quick Health Check

1. Land on dashboard
2. See pass/fail status immediately in header
3. Check pass rate card (should be green)
4. Done in 3 seconds

### Flow 2: Investigate Failure

1. See red "X FAILED" badge
2. Scan failure breakdown banner
3. Click failed scenario in list (appears first)
4. Read Summary tab for quick context
5. Switch to Conversation tab for details
6. Find exact turn where it failed
7. Read judge notes to understand why

### Flow 3: Compare Runs

(Future feature - infrastructure ready)
1. Select different run from dropdown
2. Dashboard updates with that run's data
3. Compare pass rates and failures
4. Export both for side-by-side analysis

## 🚀 Launch Instructions

### Start the Wizard

```bash
cd packages/wizard-backend
node dist/server.js
```

Then open: **http://localhost:3456**

### View with Real Data

1. Run evaluations first:
```bash
cd demo
OPENAI_API_KEY="..." node ../packages/cli/dist/cli.js run demo
```

2. Launch wizard
3. Click "Dashboard" tab
4. Marvel at the purple glory

## 🎨 Customization

### Change Color Theme

Edit `packages/wizard-frontend/tailwind.config.js`:

```js
colors: {
  primary: {
    // Change these values to any color!
    500: '#your-color-here',
    600: '#darker-variant',
    // ...
  }
}
```

### Adjust Gradient

Edit `packages/wizard-frontend/src/index.css`:

```css
background: linear-gradient(135deg, #color1, #color2, #color3);
```

### Custom Animations

Add to `tailwind.config.js`:

```js
animation: {
  'my-effect': 'my-effect 2s ease infinite',
},
keyframes: {
  'my-effect': {
    '0%': { /* start state */ },
    '100%': { /* end state */ },
  }
}
```

## 📱 Responsive Design

Currently optimized for desktop (1440px+). Mobile support coming soon with:
- Collapsible scenario list
- Full-width detail pane
- Swipeable tabs
- Touch-friendly interactions

## 🎯 Product Owner Benefits

### For Non-Technical PMs

- **Visual Status** - No need to read JSON
- **Clear Failures** - Red badges jump out
- **English Explanations** - Judge provides reasoning
- **No Terminal** - Beautiful browser UI

### For Technical PMs

- **Quick Triage** - Failure breakdown shows patterns
- **Deep Inspection** - Full conversation traces
- **Artifact Export** - Download raw data anytime
- **Search & Filter** - Find specific scenarios fast

### For Leadership

- **Pass Rate Metrics** - Track quality over time
- **Duration Tracking** - Understand eval costs
- **Trend Indicators** - See if things are improving
- **Professional UI** - Demo to stakeholders

## 🔮 Future Enhancements

**Phase 2**
- [ ] Run comparison view (side-by-side)
- [ ] Diff highlighting (what changed between runs)
- [ ] Model selector (toggle between models)
- [ ] Multi-select scenarios for bulk re-run

**Phase 3**
- [ ] Historical charts (pass rate over time)
- [ ] Failure categorization (auto-group similar failures)
- [ ] Team assignment (assign owners to failures)
- [ ] Export to Slack/Jira

**Phase 4**
- [ ] Real-time running (watch scenarios execute live)
- [ ] Inline scenario editing (fix and re-run)
- [ ] AI suggestions ("This failure looks like...")
- [ ] Custom dashboards (create your own views)

## 💜 Why Purple?

1. **Professional** - Not as playful as blue, more sophisticated
2. **Distinctive** - Stands out from typical dev tools
3. **Modern** - Fits current design trends
4. **Premium** - Conveys quality and attention to detail
5. **Brand** - Makes EvalDeck instantly recognizable

## 🎉 You're Ready!

Your dashboard is:
- ✅ Built and compiled
- ✅ Fully typed with TypeScript
- ✅ Responsive and smooth
- ✅ Production-ready
- ✅ Absolutely gorgeous

**Open http://localhost:3456 and prepare to be amazed! 🟣✨**
