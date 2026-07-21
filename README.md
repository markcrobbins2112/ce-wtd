---
title: README
---

# README

**Write That Down!** is a high-velocity structured note-taking system for Visual Studio Code. It organizes your project intelligence into an A-Z classification system—from **Associates** to **Zones**—using a logical hierarchical ID pattern (`Prefix-ID-Slug.md`).

This extension provides a keyboard-centric interface to create, open, link, and manage the completion status of your project documentation without ever leaving your editor.

## 🚀 Key Features

- **A-Z Classification**: 26 pre-defined categories (Features, Specs, Tasks, Bugs, etc.) to keep every thought in its right place.
- **Hierarchical IDs**: Automatic ID generation (e.g., `F-0001` for a Feature) and logical sub-item nesting (e.g., `F-0001.0001` for a child component).
- **Integrated Live-Picker**: A single unified UI for searching, creating, and modifying notes.
- **7 Powerful Workflow Modes**:
    - `✨ New`: Create top-level items or nested sub-items using slugified titles.
    - `📖 Open`: Toggle completion checkboxes and open files instantly.
    - `📋 Copy`: Copy Markdown wikilinks `[[ID]]` to your clipboard.
    - `💉 Inject`: Paste wikilinks directly into your active editor at the cursor.
    - `✅ Done`: Batch mark items as completed.
    - `☑️ Undone`: Revert completed items back to "To-Do" status.
    - `🖋️ Retitle`: Rename filenames and update YAML titles globally.
- **Auto-Sync Hierarchy**: Automatically updates `# Parent`, `# Siblings`, and `# Children` headers within your notes to maintain a navigable web of information.
- **Context-Aware Bindings**: Shortcuts that only take over your keyboard when the WTD menu is active.

---

## 🛠 Usage

### 1. The Main Menu
Press `Ctrl+Shift+P` and type `WTD: Types Menu` to see a high-level overview of your project.
- **Category Stats**: See exactly how many items are `Done` vs `Todo` for each type.
- **🌐 All Items**: A global view of every note in your system, sorted by the most recently modified.

### 2. The Type Picker
Select a category (like `🍿 Features`) to view its files.
- **Live Search**: Type to filter files.
- **Mode Bar**: The top item shows the current mode: `🔹✨N   📖O   📋C   💉I...`
- **Multi-Select**: Press `Alt+1` to toggle between acting on a single file or a batch of files.

---

## ⌨️ Context-Aware Keybindings

### When the WTD Picker is open:
| Key | Action | Mode |
|:--- |:--- |:--- |
| `Alt` + `→` / `←` | Cycle Mode Forward/Backward | All |
| `Alt` + `Home` / `End` | Jump to First/Last Mode | All |
| `Alt` + `N` | **New** Mode | ✨ |
| `Alt` + `O` | **Open** Mode | 📖 |
| `Alt` + `C` | **Copy** Mode | 📋 |
| `Alt` + `I` | **Inject** Mode | 💉 |
| `Alt` + `D` | **Done** Mode | ✅ |
| `Alt` + `U` | **Undone** Mode | ☑️ |
| `Alt` + `R` | **Retitle** Mode | 🖋️ |
| `Alt` + `1` | **Toggle Single/Multi-Select** | Multi-select enabled modes |
| `F1` | Show Help | All |
| `F2` | Open Item | All |
| `F3` | Show Actions Menu | All |
| `F5` | Set Priority | All |
| `F11` | Set Status | All |
| `F12` | Manage Tags | All |

### When Focus is in a Markdown Editor:
Prefix everything with `Alt+F10`.

| Second Key | Action |
|:--- |:--- |
| `Alt+F10` | Open WTD Types Menu |
| `Space` | **Toggle Checkbox** (Cycle states: NEW, DONE, OK, FIXED, etc.) |
| `Ctrl+F8` | **Mark File as Done** (Sets YAML completed) |
| `Ctrl+F7` | **Mark File as Todo** (Clears YAML completed) |
| `F5` | Set Priority |
| `F11` | Set Status |
| `F12` | Manage Tags |
| `Shift+F2` | Open Markdown Preview |
| `Shift+F4` | Close Markdown Preview |
| `Backspace` | Close all Markdown files in active group |
| `Ctrl+Backspace` | Close all Markdown files in all groups |

---

## 📂 Category Definitions

| Icon | Prefix | Name | Description |
|:--- |:---: |:--- |:--- |
| 😎 | **A** | Associates | Contacts, Owners, Managers |
| 🐞 | **B** | Bugs | Defects, Deficiencies, Errors |
| 🏫 | **C** | Classes | Coding Classes |
| 📝 | **D** | Docs | Technical and User Docs |
| 🍿 | **F** | Features | Features of the Application |
| 🔬 | **S** | Specs | Software Specs |
| 🔨 | **T** | Tasks | Developer Tasks |
| ⛎ | **Y** | Why | Human Questions |
| ... | ... | ... | ... and 18 more |

---

## ⚙️ Configuration

Set your notes directory in `settings.json`:

```json
"wtd.noteFolder": "notes"
```
*Defaults to a folder named "notes" in your workspace root.*

---

## 📄 Note Structure

WTD generates notes with a clean YAML frontmatter and hierarchical placeholders:

```markdown
---
title: My New Feature
description:
created: 2023-10-27 10:00
updated: 2023-10-27 10:00
tags:
---
# Children
# Siblings
# Parent
```

**Happy Writing!** 📝