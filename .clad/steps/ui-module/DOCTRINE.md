# TaxiTranslator UI — shared doctrine (read first; written by step-ui)

Project: <project>  (Lens Studio 5.25.0.26111423)
Installed: UIKit 4.0.0, InteractionKit 4.0.0, Motion 4.0.0, Icons 4.0.0 (ListInstalledPackagesTool).
Contract: specs-build-ui `references/uikit-4.0.md` (UIKit 4.0). Theme: System3 only — the scene
`ThemeManager` (created by bootstrap-ui) sets it; modules never call setTheme.

## Helper decision
The plugin's checked-in `references/UIKitHelpers.ts` snapshot was NOT copied (header stamps "LS 5.25",
not the exact active build). Instead step-ui authored a PROJECT-LOCAL helper, already compiling:
`Assets/Scripts/UIKitHelpers.ts` — import it as `from "./UIKitHelpers"`. Read it; use it. Do not edit it.
Exports: `UI_THEME, TEXT_SIZE_PER_EM_CM (43.886), LAYER_Z (0.1), LIGHT_TEXT, emCmToTextSize, rgba,
findChild, findDescendant, adoptOrCreate, child, liftZ, faceWorldPoint, ensureCanvas, flexOn, flexItemOn,
makeText, makeIcon, loadIcon, makeRect, makeButton` + re-exports `FlexAlign, FlexAlignSelf, FlexDirection,
FlexJustify, FlexItem, FlexLayout, Button, ElementContent, TextAlignment, RoundedRectangle, CanvasController`.
Events: `import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"`
  pattern: `private _onX = new Event<void>(); public readonly onX: PublicApi<void> = this._onX.publicApi()`;
  fire with `this._onX.invoke()` (Event<string>: `invoke(name)`).
Any other symbol: confirm in `Cache/TypeScript/Src/Packages/UIKit.lspkg/Scripts/...` (read-only) or
`Support/StudioLib.d.ts` before use. `Text` has `size, weight, textFill.color, layoutRect,
horizontalOverflow (Wrap/Shrink), verticalOverflow (Shrink), sizeToFit, depthTest, lineSpacing`.
RoundedRectangle (UIKit Shape): `size: vec2, cornerRadius, backgroundColor, gradient, border, borderSize,
borderColor, opacity, renderOrder, renderMeshVisual` (no depthTest setter — use
`rr.renderMeshVisual.mainPass.depthTest` if needed; confirm in declarations).

## Cross-module rules (all four modules)
1. **Passive view.** Render what is pushed, emit intent events; no domain/flow state. Implement the declared
   `ui_api` signatures EXACTLY (names, params, return types). Do not add public API unless your prompt lists it.
2. **Scene-authored hosts.** The module's ScriptComponent sits on its `root` SceneObject (bootstrap-ui
   creates roots + surface roots at the spatial_layout poses). Resolve surfaces with
   `adoptOrCreate(root, "<SurfaceName>", <fallbackLocalPos>)` — adopt untouched if authored, create (with a
   printed warning) only as fallback. Content children (Text/icon/segment objects) are created at runtime
   under the adopted surface with the EXACT names in your prompt (tests read them by name) — reuse a child
   if one with that name already exists (makeText/makeIcon already do this).
3. **Visibility contract.** Every surface root's `enabled` == its visibility. All start hidden: after building,
   set each surface `enabled = false` (unless a show call already happened — keep a per-surface
   `visibleRequested` flag so a late onAwake never hides something already shown). Never hide by alpha only.
   Text children stay enabled; toggle the surface host only (uikit rule 7).
4. **Lifecycle-safe API.** Every public method must work even if the module's own `onAwake` has not run yet
   (a script on a disabled root does not awake until enabled; Main may call setters from its OnStart). Use an
   idempotent private `ensureBuilt()` called from `onAwake` AND at the top of every public method. Build in
   `ensureBuilt()` (createComponent works on disabled objects). Never defer wiring into an unbounded
   per-frame retry. `requireAsset` only inside lifecycle/ensureBuilt (via `loadIcon`), never at module top.
5. **Depth separation by construction.** `ensureCanvas(surfaceRoot, sizeVec2)` once per surface root (keep
   the controller in a field). Order children backing-first; the first node of each stacked coplanar layer
   gets one `liftZ(node, LAYER_Z)` (0.1 cm) — once per layer, not per nesting level.
6. **Layout = Flex.** `flexOn(surfaceRoot or a content host, FlexDirection.Column|Row, w, h, {gap,padX,padY})`
   then children via `makeText/makeIcon/flexItemOn` (they register with the parent FlexLayout). No sibling
   placement by half-width math. Exception (documented): the route map's data-driven polyline segments are
   positioned from normalized (u,v) data — that is plotted data, not sibling layout; and the RedEdgeFrame is
   one border-only RoundedRectangle (no per-strip math needed). Do not put a FlexItem/Text on the same
   SceneObject as a RoundedRectangle backing — backing goes on its own child created first.
7. **Additive display.** Light text (`textColor` default (0.95,0.95,0.92)), NO dark backplates. "frame"
   containers = transparent fill + thin light border (`makeRect(host,w,h,{border:true,borderSize:0.25,
   borderColor:rgba(textColor,0.55), fill: vec4(1,1,1,0)})`) or a very faint light fill (alpha <= 0.08).
8. **Text size is typography:** size = em-cm * 43.886 (`emCmToTextSize`). Bold = `t.weight = 700`.
   Long text: `makeText(..., {wrap:true, shrinkToFit:true})` lets the engine shrink to the box.
9. **Icons** (from `.clad/steps/icon.json`, all confirmed on disk >1 KB). From `Assets/Scripts/*.ts` load
   with `loadIcon("../Icons/<name>.png")` inside ensureBuilt:
   record_voice_over, menu_book, volume_up, check_circle, warning, euro, hotel, schedule, subtitles.
   `translate` FAILED to import -> use `subtitles` for the subtitle-panel marker. If loadIcon returns null,
   render text-only and list the icon in `text_only_fallbacks`.
10. **Buttons** (seat controls only): `makeButton(namedHost, {...})` — real UIKit Button (theme hover
    highlight, IK Interactable/collider) on the SceneObject whose NAME LEAF pinches. Capsule + "Primary".
11. **Tunables** listed in your prompt are `@input` fields with the stated defaults (`@input @hint(...)`;
    sliders via `@widget(new SliderWidget(min,max,step))`). Guard numeric inputs that size geometry against 0.
12. Print one `[<ClassName>] built` line at the end of ensureBuilt (lifecycle evidence for verification).
13. Only write your own file. Do not recompile (step-ui does it once across the set).

## Geometry (from plan.spatial_layout; world == root-local for WindshieldUI/SeatControls roots at origin)
- Rear-seat eye point = world (0,0,0), looking -Z. Windshield text plane z=-147 (~147 cm away).
- Map: RouteMap root at world (10,1,-149), 140x70; u,v 0..1 from bottom-left -> local x=(u-0.5)*140, y=(v-0.5)*70.
- RedEdgeFrame: Camera child at local (0,0,-100), 44x62 rect.
