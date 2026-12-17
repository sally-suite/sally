import React, { useCallback, useEffect, useMemo, useState } from "react";

import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { matchTextWithWeight } from "chat-list/utils/search";
import { skillList } from "chat-list/skills";
import { getProjectFileService, FileEntry } from "chat-list/service/file";
import { Loader2, FileText, Wand2, MessageSquare, AtSign } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Contact } from "chat-list/types/api/email";
import emailApi from "@api/email";

interface ICommandsProps {
  input: string;
  className: string;
  style?: React.CSSProperties;
}

interface IQuickPrompt {
  name: string;
  prompt: string;
}

interface IFlatItem {
  type: "skill" | "file" | "prompt" | "contact";
  skill?: { name: string; displayName?: string; description: string };
  file?: FileEntry;
  prompt?: IQuickPrompt;
  contact?: Contact;
}

export default React.memo(function Commands(props: ICommandsProps) {
  const { input, className = "", style = {} } = props;
   const { t } = useTranslation(['base']);
  const [visible, setVisible] = useState(false);
  const [skills, setSkills] = useState<
    { name: string; displayName?: string; description: string; instruction: string }[]
  >([]);
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [filteredSkills, setFilteredSkills] = useState<
    { name: string; displayName?: string; description: string; instruction: string }[]
  >([]);
  const [filteredFiles, setFilteredFiles] = useState<FileEntry[]>([]);
  const [filteredPrompts, setFilteredPrompts] = useState<IQuickPrompt[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [filteredContacts, setFilteredContacts] = useState<Contact[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const docType = chatActions.docType;
  const setText = chatActions.setText;
  const prompts = chatActions.prompts;
  const currentProject = useProjectStore((s) => s.currentProject);
  const [anchor, setAnchor] = useState<{ trigger: "/" | "@"; pos: number; query: string } | null>(null);

  // Build flattened list for keyboard navigation
  const flatList = useMemo<IFlatItem[]>(() => {
    const items: IFlatItem[] = [];
    if (anchor?.trigger === "@") {
      // When mentioning a contact, only contacts are shown
      filteredContacts.forEach((c) => items.push({ type: "contact", contact: c }));
      return items;
    }
    if (filteredSkills.length > 0) {
      filteredSkills.forEach((s) => items.push({ type: "skill", skill: s }));
    }
    if (filteredFiles.length > 0) {
      filteredFiles.forEach((f) => items.push({ type: "file", file: f }));
    }
    if (filteredPrompts.length > 0) {
      filteredPrompts.forEach((p) => items.push({ type: "prompt", prompt: p }));
    }
    return items;
  }, [filteredSkills, filteredFiles, filteredPrompts, filteredContacts, anchor]);

  const showPanel = () => {
    setVisible(true);
  };

  const loadData = useCallback(async () => {
    if (skills.length > 0 && files.length > 0) {
      return;
    }
    setLoading(true);
    try {
      let skillData: {
        name: string;
        displayName?: string;
        description: string;
        instruction: string;
      }[] = [];
      if (docType) {
        skillData = await skillList(docType);
      }
      setSkills(skillData);
      setFilteredSkills(skillData);

      let fileData: FileEntry[] = [];
      if (currentProject) {
        const service = getProjectFileService();
        if (service) {
          const list = await service.readDir("/", { recursive: true });
          fileData = list.filter((f) => !f.isDirectory) || [];
        }
      }
      setFiles(fileData);
      setFilteredFiles(fileData);
    } catch (e) {
      console.error("Failed to load commands data", e);
    } finally {
      setLoading(false);
    }
  }, [docType, currentProject, skills.length, files.length]);

  // Load contacts once for the "@" mention
  const loadContacts = useCallback(async () => {
    if (!emailApi.getContacts || contacts.length > 0) {
      return;
    }
    setContactsLoading(true);
    try {
      const list = await emailApi.getContacts(50);
      setContacts(list || []);
      setFilteredContacts(list || []);
    } catch (e) {
      console.error("Failed to load contacts", e);
    } finally {
      setContactsLoading(false);
    }
  }, [contacts.length]);

  // Search contacts on the server side when the "@" query changes (debounced)
  useEffect(() => {
    if (anchor?.trigger !== "@") {
      return;
    }
    const query = anchor.query.trim();
    if (!query || !emailApi.searchContacts) {
      // Empty query: show the locally loaded contacts
      setFilteredContacts(contacts);
      return;
    }
    const timer = setTimeout(async () => {
      setContactsLoading(true);
      try {
        const lowerQ = query.toLowerCase();
        // First filter the local list for instant feedback
        const localMatches = contacts.filter((c) => {
          const email = c.emailAddresses?.[0] || "";
          return (
            c.displayName.toLowerCase().includes(lowerQ) ||
            email.toLowerCase().includes(lowerQ)
          );
        });
        if (localMatches.length > 0) {
          setFilteredContacts(localMatches);
        }
        const remote = await emailApi.searchContacts!(query, 10);
        setFilteredContacts(remote || localMatches);
      } catch (e) {
        console.error("Failed to search contacts", e);
      } finally {
        setContactsLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor?.trigger, anchor?.query]);

  const selectItem = useCallback(
    (item: IFlatItem) => {
      if (!setText || !anchor) return;
      const prefix = input.slice(0, anchor.pos);
      if (item.type === "skill" && item.skill) {
        setText(`${prefix}/${item.skill.name} `);
      } else if (item.type === "file" && item.file) {
        setText(`${prefix}${item.file.path} `);
      } else if (item.type === "prompt" && item.prompt) {
        // Append prompt after the trigger position
        setText(`${prefix}${item.prompt.prompt} `);
      } else if (item.type === "contact" && item.contact) {
        const email = item.contact.emailAddresses?.[0] || "";
        setText(`${prefix}@${item.contact.displayName} <${email}> `);
      }
      setVisible(false);
    },
    [setText, anchor, input]
  );

  const onSelectSkill = (item: { name: string }) => {
    if (!setText || !anchor) return;
    const prefix = input.slice(0, anchor.pos);
    setText(`${prefix}/${item.name} `);
    setVisible(false);
  };

  const onSelectFile = (item: FileEntry) => {
    if (!setText || !anchor) return;
    const prefix = input.slice(0, anchor.pos);
    setText(`${prefix}${item.path} `);
    setVisible(false);
  };

  const onSelectPrompt = (item: IQuickPrompt) => {
    if (!setText || !anchor) return;
    const prefix = input.slice(0, anchor.pos);
    setText(`${prefix}${item.prompt} `);
    setVisible(false);
  };

  // Find the last trigger character (@ or /) in the input
  // Only triggers after a word boundary (space or start of string)
  const parseInput = useCallback((text: string) => {
    if (!text) return null;
    // Find the last occurrence of @ or / that's at word boundary
    let lastPos = -1;
    let lastTrigger: "/" | "@" | null = null;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if ((ch === "/" || ch === "@") && (i === 0 || text[i - 1] === " ")) {
        lastPos = i;
        lastTrigger = ch;
      }
    }
    if (lastPos === -1 || !lastTrigger) return null;
    const query = text.slice(lastPos + 1);
    // Only show if there's no space in the query (i.e. still typing the command)
    if (query.includes(" ")) return null;
    return { trigger: lastTrigger, pos: lastPos, query };
  }, []);

  const onInputChange = useCallback(() => {
    const result = parseInput(input);
    if (!result) {
      setFilteredSkills(skills);
      setFilteredFiles(files);
      setFilteredPrompts(prompts || []);
      return;
    }
    const { query } = result;
    if (query) {
      const lowerQ = query.toLowerCase();

      // Check each skill: prefix match only (startswith)
      const matchedSkills = skills.filter((s) =>
        s.name.toLowerCase().startsWith(lowerQ)
      );
      // Check each file: prefix match only (startswith)
      const matchedFiles = files.filter((f) =>
        f.name.toLowerCase().startsWith(lowerQ)
      );
      // Check each prompt: prefix match only (startswith)
      const matchedPrompts = (prompts || []).filter((p) =>
        p.name.toLowerCase().startsWith(lowerQ)
      );

      // If no prefix matches at all across ALL sections, fallback
      if (matchedSkills.length === 0 && matchedFiles.length === 0 && matchedPrompts.length === 0) {
        setFilteredSkills(
          skills.filter((s) => {
            const { weight, match } = matchTextWithWeight(s.name, query);
            return match;
          })
        );
        setFilteredFiles(
          files.filter((f) => {
            const { weight, match } = matchTextWithWeight(f.name, query);
            return match;
          })
        );
        setFilteredPrompts(
          (prompts || []).filter((p) =>
            p.name.toLowerCase().includes(lowerQ)
          )
        );
      } else {
        // Only prefix-matched items
        setFilteredSkills(matchedSkills);
        setFilteredFiles(matchedFiles);
        setFilteredPrompts(matchedPrompts);
      }
    } else {
      setFilteredSkills(skills);
      setFilteredFiles(files);
      setFilteredPrompts(prompts || []);
    }
    setSelectedIndex(0);
  }, [input, skills, files, prompts, parseInput]);

  // Keyboard navigation
  useEffect(() => {
    if (!visible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (flatList.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % flatList.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + flatList.length) % flatList.length);
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        e.stopPropagation();
        selectItem(flatList[selectedIndex]);
      } else if (e.key === "Escape") {
        setVisible(false);
      }
    };

    // Use capture phase to intercept before send logic
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [visible, flatList, selectedIndex, selectItem]);

  useEffect(() => {
    const result = parseInput(input);
    if (!result) {
      setVisible(false);
      setAnchor(null);
      return;
    }
    setAnchor(result);
    showPanel();
    loadData();
    if (result.trigger === "@") {
      loadContacts();
    }
    onInputChange();
  }, [input]);

  // Reset files when project changes so loadData re-fetches for the new project
  useEffect(() => {
    setFiles([]);
    setFilteredFiles([]);
  }, [currentProject]);

  useEffect(() => {
    onInputChange();
  }, [skills, files]);

  // Reset selection when list changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [filteredSkills.length, filteredFiles.length]);

  if (!visible) {
    return null;
  }

  const hasSkills = filteredSkills.length > 0;
  const hasFiles = filteredFiles.length > 0;
  const hasPrompts = filteredPrompts.length > 0;
  const hasContacts = filteredContacts.length > 0;
  const isContactMode = anchor?.trigger === "@";

  if (isContactMode) {
    // When mentioning a contact, only the contact list is shown
    if (!hasContacts && !contactsLoading) {
      return null;
    }
    return (
      <div
        className={`markdown shadow shadow-gray-500 dark:shadow-black/30 rounded overflow-hidden bg-white dark:bg-card dark:border dark:border-border ${className}`}
        style={{
          width: "auto",
          margin: "0 5px 4px 5px",
          zIndex: 200,
          maxHeight: "40vh",
          overflowY: "auto",
          ...style,
        }}
      >
        {contactsLoading && (
          <div className="flex justify-center items-center py-3">
            <Loader2 className="animate-spin h-5 w-5 text-primary" />
          </div>
        )}
        {!contactsLoading && hasContacts && (
          <div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-gray-400 dark:text-muted-foreground uppercase tracking-wider border-b border-gray-100 dark:border-border">
              <AtSign className="h-3 w-3 dark:text-muted-foreground" />
              <span>{t("common.contacts", "Contacts")}</span>
            </div>
            {filteredContacts.map((item, idx) => {
              const email = item.emailAddresses?.[0] || "";
              return (
                <div
                  className={`flex flex-row items-center h-8 px-3 cursor-pointer ${idx === selectedIndex ? "bg-gray-100 dark:bg-secondary" : "hover:bg-gray-100 dark:hover:bg-accent dark:text-foreground"}`}
                  key={item.id}
                  onClick={selectItem.bind(null, { type: "contact", contact: item })}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  <span className="truncate text-sm dark:text-foreground">{item.displayName}</span>
                  {email && (
                    <span className="ml-2 truncate text-xs text-gray-400 dark:text-muted-foreground">{email}</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (!hasSkills && !hasFiles && !hasPrompts) {
    return null;
  }

  let globalIdx = -1;

  return (
    <div
      className={`markdown shadow shadow-gray-500 dark:shadow-black/30 rounded overflow-hidden bg-white dark:bg-card dark:border dark:border-border ${className}`}
      style={{
        width: "auto",
        margin: "0 5px 4px 5px",
        zIndex: 200,
        maxHeight: "40vh",
        overflowY: "auto",
        ...style,
      }}
    >
      {loading && (
        <div className="flex justify-center items-center py-3">
          <Loader2 className="animate-spin h-5 w-5 text-primary" />
        </div>
      )}

      {!loading && hasSkills && (
        <>
          <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-gray-400 dark:text-muted-foreground uppercase tracking-wider border-b border-gray-100 dark:border-border">
            <Wand2 className="h-3 w-3 dark:text-muted-foreground" />
            <span>
                {t("common.skill","Skills")}
            </span>
          </div>
          <div>
            {filteredSkills.map((item) => {
              globalIdx++;
              const idx = globalIdx;
              return (
                <div
                  className={`flex flex-row items-center h-8 px-3 cursor-pointer ${idx === selectedIndex ? "bg-gray-100 dark:bg-secondary" : "hover:bg-gray-100 dark:hover:bg-accent dark:text-foreground"}`}
                  key={item.name}
                  onClick={onSelectSkill.bind(null, item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  <code className="bg-transparent dark:text-foreground" style={{ background: 'transparent', padding: 0 }}>{item.name}</code>
                </div>
              );
            })}
          </div>
        </>
      )}

      {!loading && hasPrompts && (
        <>
          <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-gray-400 dark:text-muted-foreground uppercase tracking-wider border-b border-gray-100 dark:border-border">
            <MessageSquare className="h-3 w-3 dark:text-muted-foreground" />
            <span>{t("common.prompt","Prompts")}</span>
          </div>
          <div>
            {filteredPrompts.map((item) => {
              globalIdx++;
              const idx = globalIdx;
              return (
                <div
                  className={`flex flex-row items-center h-8 px-3 cursor-pointer ${idx === selectedIndex ? "bg-gray-100 dark:bg-secondary" : "hover:bg-gray-100 dark:hover:bg-accent dark:text-foreground"}`}
                  key={item.name}
                  onClick={onSelectPrompt.bind(null, item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  <code className="bg-transparent dark:text-foreground" style={{ background: 'transparent', padding: 0 }}>{item.name}</code>
                </div>
              );
            })}
          </div>
        </>
      )}

      {!loading && hasFiles && (
        <>
          <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-gray-400 dark:text-muted-foreground uppercase tracking-wider border-b border-gray-100 dark:border-border">
            <FileText className="h-3 w-3 dark:text-muted-foreground" />
            <span>
              {t("common.files","Files")}
            </span>
          </div>
          <div>
            {filteredFiles.map((item) => {
              globalIdx++;
              const idx = globalIdx;
              return (
                <div
                  className={`flex flex-row items-center h-8 px-3 cursor-pointer ${idx === selectedIndex ? "bg-gray-100 dark:bg-secondary" : "hover:bg-gray-100 dark:hover:bg-accent dark:text-foreground"}`}
                  key={item.path}
                  onClick={onSelectFile.bind(null, item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  <code className="truncate bg-transparent dark:text-foreground" style={{ background: 'transparent', padding: 0 }}>{item.path}</code>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
});