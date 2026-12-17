<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep shared theme colors and decorative styles in src/styles.css, and reuse KittyAccent/KittyRibbon for mascot details so every screen stays visually consistent.
- Use the shared Button component for counting and report actions so focus and disabled states remain consistent.
- Keep the home menu at / and the existing ingredient workflow at /contagem; preserve the ingredient draft key so moving screens does not lose drafts.
- Share the Sheets transport with an optional spreadsheet ID; keep ingredient defaults separate from the utensil model to prevent cross-sheet writes.
- Utensil synchronization uses persisted client baselines and optimistic per-cell comparisons; poll only while visible and never automatically overwrite a conflicting local edit.
- Detect external utensil edits by comparing a previous successful read with current values; only stamp C2 when quantities changed without a newer timestamp. Detection requires an open app, not a background Sheets trigger.
