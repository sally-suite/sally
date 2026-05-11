"use client"

import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/Button"
import { Textarea } from "@/components/ui/textarea"
import React, { useState, useEffect } from 'react'
import { Download } from 'lucide-react'

const manifest = {
  office: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"
  xmlns:ov="http://schemas.microsoft.com/office/taskpaneappversionoverrides" xsi:type="TaskPaneApp">
  <Id>76C0E0A1-3445-4F1F-8DC9-9D37917FEC4F</Id>
  <Version>1.16.0.0</Version>
  <ProviderName>Shenzhen Shitu Management Consulting Co., Ltd</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="Sally Suite" />
  <Description DefaultValue="Sally Suite is an artificial intelligence assistant." />
  <IconUrl DefaultValue="{hostname}/office-chat/assets/logo-32.png" />
  <HighResolutionIconUrl DefaultValue="{hostname}/office-chat/assets/logo-64.png" />
  <SupportUrl DefaultValue="https://www.sally.bot/#contact" />
  <AppDomains>
    <AppDomain>https://www.sally.bot</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Workbook" />
    <Host Name="Document" />
    <Host Name="Presentation" />
  </Hosts>
  <Requirements>
    <Sets DefaultMinVersion="1.1">
      <Set Name="SharedRuntime" MinVersion="1.1" />
    </Sets>
  </Requirements>
  <DefaultSettings>
    <SourceLocation DefaultValue="{hostname}/office-chat/sheet-chat/index.html" />
  </DefaultSettings>
  <Permissions>ReadWriteDocument</Permissions>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/taskpaneappversionoverrides"
    xsi:type="VersionOverridesV1_0">
    <Hosts>
      <Host xsi:type="Workbook">
        <Runtimes>
          <Runtime resid="SheetChat.Url" lifetime="long" />
        </Runtimes>
        <DesktopFormFactor>
          <GetStarted>
            <Title resid="GetStarted.Title" />
            <Description resid="GetStarted.Description" />
            <LearnMoreUrl resid="GetStarted.LearnMoreUrl" />
          </GetStarted>
          <ExtensionPoint xsi:type="PrimaryCommandSurface">
            <CustomTab id="SallySuiteTab">
              <Group id="SallyGroup">
                <Label resid="SheetChatButton.Label" />
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16" />
                  <bt:Image size="32" resid="Icon.32x32" />
                  <bt:Image size="80" resid="Icon.80x80" />
                </Icon>
                <Control xsi:type="Button" id="TaskpaneButton">
                  <Label resid="SheetChatButton.Label" />
                  <Supertip>
                    <Title resid="SheetChatButton.Label" />
                    <Description resid="LaunchButton.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="Icon.16x16" />
                    <bt:Image size="32" resid="Icon.32x32" />
                    <bt:Image size="80" resid="Icon.80x80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>SallyPanel</TaskpaneId>
                    <SourceLocation resid="SheetChat.Url" />
                  </Action>
                </Control>
              </Group>
              <Group id="SheetAgentGroup">
                <Label resid="OtherAgentsGroup" />
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16" />
                  <bt:Image size="32" resid="Icon.32x32" />
                  <bt:Image size="80" resid="Icon.80x80" />
                </Icon>
                <Control xsi:type="Button" id="SheetFomulaButton">
                  <Label resid="SheetFormula.Label" />
                  <Supertip>
                    <Title resid="SheetFormula.Label" />
                    <Description resid="SheetFormula.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="formula-16" />
                    <bt:Image size="32" resid="formula-32" />
                    <bt:Image size="80" resid="formula-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>SheetForumula</TaskpaneId>
                    <SourceLocation resid="SheetFormula.Url" />
                  </Action>
                </Control>
                <Control xsi:type="Button" id="DataAnalysisButton">
                  <Label resid="DataAnalysis.Label" />
                  <Supertip>
                    <Title resid="DataAnalysis.Label" />
                    <Description resid="DataAnalysis.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="data-16" />
                    <bt:Image size="32" resid="data-32" />
                    <bt:Image size="80" resid="data-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>DataAnalysis</TaskpaneId>
                    <SourceLocation resid="Python.Url" />
                  </Action>
                </Control>
                <Control xsi:type="Button" id="VbaButton">
                  <Label resid="Vba.Label" />
                  <Supertip>
                    <Title resid="Vba.Label" />
                    <Description resid="Vba.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="vba-16" />
                    <bt:Image size="32" resid="vba-32" />
                    <bt:Image size="80" resid="vba-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>VbaPanel</TaskpaneId>
                    <SourceLocation resid="Vba.Url" />
                  </Action>
                </Control>
                <Control xsi:type="Button" id="TranslateButton">
                  <Label resid="SheetTranslate.Label" />
                  <Supertip>
                    <Title resid="SheetTranslate.Label" />
                    <Description resid="SheetTranslate.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="translate-16" />
                    <bt:Image size="32" resid="translate-32" />
                    <bt:Image size="80" resid="translate-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>SheetTranslate</TaskpaneId>
                    <SourceLocation resid="SheetTranslate.Url" />
                  </Action>
                </Control>
                <Control xsi:type="Button" id="GenerateRowButton">
                  <Label resid="SheetGenerate.Label" />
                  <Supertip>
                    <Title resid="SheetGenerate.Label" />
                    <Description resid="SheetGenerate.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="steps-16" />
                    <bt:Image size="32" resid="steps-32" />
                    <bt:Image size="80" resid="steps-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>SheetGenerate</TaskpaneId>
                    <SourceLocation resid="SheetGenerate.Url" />
                  </Action>
                </Control>
              </Group>
              <Group id="SheetImageGroup">
                <Label resid="ImageScanner" />
                <Icon>
                  <bt:Image size="16" resid="image-16" />
                  <bt:Image size="32" resid="image-32" />
                  <bt:Image size="80" resid="image-80" />
                </Icon>
                <Control xsi:type="Button" id="ImagePanelButton">
                  <Label resid="Image.Label" />
                  <Supertip>
                    <Title resid="Image.Label" />
                    <Description resid="Image.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="image-16" />
                    <bt:Image size="32" resid="image-32" />
                    <bt:Image size="80" resid="image-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>SheetImagePanel</TaskpaneId>
                    <SourceLocation resid="SheetImage.Url" />
                  </Action>
                </Control>
              </Group>
              <Group id="SheetHelpGroup">
                <Label resid="WordHelpGroup" />
                <Icon>
                  <bt:Image size="16" resid="connect-16" />
                  <bt:Image size="32" resid="connect-32" />
                  <bt:Image size="80" resid="connect-80" />
                </Icon>
                <Control xsi:type="Button" id="HelpPanelButton">
                  <Label resid="Help.Label" />
                  <Supertip>
                    <Title resid="Help.Label" />
                    <Description resid="Help.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="connect-16" />
                    <bt:Image size="32" resid="connect-32" />
                    <bt:Image size="80" resid="connect-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>SheetHelpPanel</TaskpaneId>
                    <SourceLocation resid="SheetHelpChat.Url" />
                  </Action>
                </Control>
              </Group>
              <Label resid="SallySuiteButton.Label" />
            </CustomTab>
          </ExtensionPoint>
        </DesktopFormFactor>
      </Host>
      <Host xsi:type="Document">
        <DesktopFormFactor>
          <GetStarted>
            <Title resid="GetStarted.Title" />
            <Description resid="GetStarted.Description" />
            <LearnMoreUrl resid="GetStarted.LearnMoreUrl" />
          </GetStarted>
          <FunctionFile resid="DocCommands.Url" />
          <ExtensionPoint xsi:type="PrimaryCommandSurface">
            <CustomTab id="WordTabHome">
              <Group id="WordSallyGroup">
                <Label resid="SallySuiteGroup" />
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16" />
                  <bt:Image size="32" resid="Icon.32x32" />
                  <bt:Image size="80" resid="Icon.80x80" />
                </Icon>
                <Control xsi:type="Button" id="SallyWordPanelButton">
                  <Label resid="WordChatButton.Label" />
                  <Supertip>
                    <Title resid="WordChatButton.Label" />
                    <Description resid="LaunchButton.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="Icon.16x16" />
                    <bt:Image size="32" resid="Icon.32x32" />
                    <bt:Image size="80" resid="Icon.80x80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordChatPanel</TaskpaneId>
                    <SourceLocation resid="WordChat.Url" />
                  </Action>
                </Control>
              </Group>
              <Group id="WordPaperGroup">
                <Label resid="WordPaperGroup" />
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16" />
                  <bt:Image size="32" resid="Icon.32x32" />
                  <bt:Image size="80" resid="Icon.80x80" />
                </Icon>
                <Control xsi:type="Button" id="PaperPanelButton">
                  <Label resid="Word.Paper.Label" />
                  <Supertip>
                    <Title resid="Word.Paper.Label" />
                    <Description resid="Word.Paper.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="paper-16" />
                    <bt:Image size="32" resid="paper-32" />
                    <bt:Image size="80" resid="paper-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordPaperPanel</TaskpaneId>
                    <SourceLocation resid="Paper.Url" />
                  </Action>
                </Control>
                <Control xsi:type="Button" id="ReferPanelButton">
                  <Label resid="Word.Refer.Label" />
                  <Supertip>
                    <Title resid="Word.Refer.Label" />
                    <Description resid="Word.Refer.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="refer-16" />
                    <bt:Image size="32" resid="refer-32" />
                    <bt:Image size="80" resid="refer-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordPaperPanel</TaskpaneId>
                    <SourceLocation resid="WordReferences.Url" />
                  </Action>
                </Control>

                <Control xsi:type="Button" id="FlowPanelButton">
                  <Label resid="Word.Info.Label" />
                  <Supertip>
                    <Title resid="Word.Info.Label" />
                    <Description resid="Word.Info.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="flow-16" />
                    <bt:Image size="32" resid="flow-32" />
                    <bt:Image size="80" resid="flow-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordPaperPanel</TaskpaneId>
                    <SourceLocation resid="Flow.Url" />
                  </Action>
                </Control>
                <Control xsi:type="Button" id="ResearchPlotButton">
                  <Label resid="Word.Plot.Label" />
                  <Supertip>
                    <Title resid="Word.Plot.Label" />
                    <Description resid="Word.Plot.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="plot-16" />
                    <bt:Image size="32" resid="plot-32" />
                    <bt:Image size="80" resid="plot-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordPaperPanel</TaskpaneId>
                    <SourceLocation resid="Plot.Url" />
                  </Action>
                </Control>
                <Control xsi:type="Button" id="FomulaPanelButton">
                  <Label resid="Word.EquationNumbering.Label" />
                  <Supertip>
                    <Title resid="Word.EquationNumbering.Label" />
                    <Description resid="Word.EquationNumbering.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="equation-numbering-16" />
                    <bt:Image size="32" resid="equation-numbering-32" />
                    <bt:Image size="80" resid="equation-numbering-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordPaperPanel</TaskpaneId>
                    <SourceLocation resid="FormulaNumbering.Url" />
                  </Action>
                </Control>
                <Control xsi:type="Button" id="LatexPanelButton">
                  <Label resid="Word.Latex.Label" />
                  <Supertip>
                    <Title resid="Word.Latex.Label" />
                    <Description resid="Word.Latex.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="latex-16" />
                    <bt:Image size="32" resid="latex-32" />
                    <bt:Image size="80" resid="latex-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>LatexPanel</TaskpaneId>
                    <SourceLocation resid="Latex.Url" />
                  </Action>
                </Control>
                <Control xsi:type="Button" id="MarkdownPanelButton">
                  <Label resid="Word.MarkToWord.Label" />
                  <Supertip>
                    <Title resid="Word.MarkToWord.Label" />
                    <Description resid="Word.MarkToWord.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="mark-16" />
                    <bt:Image size="32" resid="mark-32" />
                    <bt:Image size="80" resid="mark-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>MarkdownPanel</TaskpaneId>
                    <SourceLocation resid="MarkToWord.Url" />
                  </Action>
                </Control>
              </Group>

              <Group id="WordDataGroup">
                <Label resid="WordDataGroup" />
                <Icon>
                  <bt:Image size="16" resid="data-16" />
                  <bt:Image size="32" resid="data-32" />
                  <bt:Image size="80" resid="data-80" />
                </Icon>
                <Control xsi:type="Button" id="DataPanelButton">
                  <Label resid="Word.Data.Label" />
                  <Supertip>
                    <Title resid="Word.Data.Label" />
                    <Description resid="Word.Data.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="data-16" />
                    <bt:Image size="32" resid="data-32" />
                    <bt:Image size="80" resid="data-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordDataPanel</TaskpaneId>
                    <SourceLocation resid="Data.Url" />
                  </Action>
                </Control>
              </Group>
              <Group id="WordImageGroup">
                <Label resid="ImageScanner" />
                <Icon>
                  <bt:Image size="16" resid="image-16" />
                  <bt:Image size="32" resid="image-32" />
                  <bt:Image size="80" resid="image-80" />
                </Icon>
                <Control xsi:type="Button" id="ImagePanelButton">
                  <Label resid="Image.Label" />
                  <Supertip>
                    <Title resid="Image.Label" />
                    <Description resid="Image.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="image-16" />
                    <bt:Image size="32" resid="image-32" />
                    <bt:Image size="80" resid="image-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordImagePanel</TaskpaneId>
                    <SourceLocation resid="Image.Url" />
                  </Action>
                </Control>
              </Group>
              <Group id="WordFormatGroup">
                <Label resid="Format.Label" />
                <Icon>
                  <bt:Image size="16" resid="format-16" />
                  <bt:Image size="32" resid="format-32" />
                  <bt:Image size="80" resid="format-80" />
                </Icon>
                <Control xsi:type="Button" id="FormatPanelButton">
                  <Label resid="Format.Label" />
                  <Supertip>
                    <Title resid="Format.Label" />
                    <Description resid="Format.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="format-16" />
                    <bt:Image size="32" resid="format-32" />
                    <bt:Image size="80" resid="format-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>FormatPanel</TaskpaneId>
                    <SourceLocation resid="Format.Url" />
                  </Action>
                </Control>
              </Group>
              <Group id="WordWritingGroup">
                <Label resid="WordWritingGroup" />
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16" />
                  <bt:Image size="32" resid="Icon.32x32" />
                  <bt:Image size="80" resid="Icon.80x80" />
                </Icon>
                <Control xsi:type="Button" id="ExpandButton">
                  <Label resid="Writing.Makelonger.Label" />
                  <Supertip>
                    <Title resid="Writing.Makelonger.Label" />
                    <Description resid="Writing.Makelonger.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="expand-16" />
                    <bt:Image size="32" resid="expand-32" />
                    <bt:Image size="80" resid="expand-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>makeLonger</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="ContinueButton">
                  <Label resid="Writing.ContinueWriting.Label" />
                  <Supertip>
                    <Title resid="Writing.ContinueWriting.Label" />
                    <Description resid="Writing.ContinueWriting.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="continue-16" />
                    <bt:Image size="32" resid="continue-32" />
                    <bt:Image size="80" resid="continue-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>contineWriting</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="ParaphraseButton">
                  <Label resid="Writing.Paraphrase.Label" />
                  <Supertip>
                    <Title resid="Writing.Paraphrase.Label" />
                    <Description resid="Writing.Paraphrase.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="paraphrase-16" />
                    <bt:Image size="32" resid="paraphrase-32" />
                    <bt:Image size="80" resid="paraphrase-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>paraphrase</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="ShorterButton">
                  <Label resid="Writing.MakeShorter.Label" />
                  <Supertip>
                    <Title resid="Writing.MakeShorter.Label" />
                    <Description resid="Writing.MakeShorter.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="shorten-16" />
                    <bt:Image size="32" resid="shorten-32" />
                    <bt:Image size="80" resid="shorten-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>makeShorter</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="SummaryButton">
                  <Label resid="Writing.Summarize.Label" />
                  <Supertip>
                    <Title resid="Writing.Summarize.Label" />
                    <Description resid="Writing.Summarize.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="summarize-16" />
                    <bt:Image size="32" resid="summarize-32" />
                    <bt:Image size="80" resid="summarize-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>summarize</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="CitationButton">
                  <Label resid="Writing.Citation.Label" />
                  <Supertip>
                    <Title resid="Writing.Citation.Label" />
                    <Description resid="Writing.Citation.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="quote-16" />
                    <bt:Image size="32" resid="quote-32" />
                    <bt:Image size="80" resid="quote-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>addCitation</FunctionName>
                  </Action>
                </Control>
              </Group>
              <Group id="WordReviewGroup">
                <Label resid="WordReviewGroup" />
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16" />
                  <bt:Image size="32" resid="Icon.32x32" />
                  <bt:Image size="80" resid="Icon.80x80" />
                </Icon>
                <Control xsi:type="Button" id="SpellButton">
                  <Label resid="Writing.Spell.Label" />
                  <Supertip>
                    <Title resid="Writing.Spell.Label" />
                    <Description resid="Writing.Spell.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="spell-16" />
                    <bt:Image size="32" resid="spell-32" />
                    <bt:Image size="80" resid="spell-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>spellCheck</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="GrammarButton">
                  <Label resid="Writing.Grammar.Label" />
                  <Supertip>
                    <Title resid="Writing.Grammar.Label" />
                    <Description resid="Writing.Grammar.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="grammar-16" />
                    <bt:Image size="32" resid="grammar-32" />
                    <bt:Image size="80" resid="grammar-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>grammarCheck</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="RemoveCommentsButton">
                  <Label resid="Writing.RemoveComments.Label" />
                  <Supertip>
                    <Title resid="Writing.RemoveComments.Label" />
                    <Description resid="Writing.RemoveComments.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="remove-comments-16" />
                    <bt:Image size="32" resid="remove-comments-32" />
                    <bt:Image size="80" resid="remove-comments-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>removeAllComments</FunctionName>
                  </Action>
                </Control>
              </Group>
              <Group id="TextTransformGroup">
                <Label resid="TextTransformGroup" />
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16" />
                  <bt:Image size="32" resid="Icon.32x32" />
                  <bt:Image size="80" resid="Icon.80x80" />
                </Icon>
                <Control xsi:type="Button" id="VisualizeTableButton">
                  <Label resid="Writing.ToTable.Label" />
                  <Supertip>
                    <Title resid="Writing.ToTable.Label" />
                    <Description resid="Writing.ToTable.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="table-16" />
                    <bt:Image size="32" resid="table-32" />
                    <bt:Image size="80" resid="table-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>convertToTable</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="VisualizeFlowchatButton">
                  <Label resid="Writing.ToFlowchart.Label" />
                  <Supertip>
                    <Title resid="Writing.ToFlowchart.Label" />
                    <Description resid="Writing.ToFlowchart.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="flowchart-16" />
                    <bt:Image size="32" resid="flowchart-32" />
                    <bt:Image size="80" resid="flowchart-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>convertToFlowchart</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="VisualizeListButton">
                  <Label resid="Writing.ToList.Label" />
                  <Supertip>
                    <Title resid="Writing.ToList.Label" />
                    <Description resid="Writing.ToList.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="list-16" />
                    <bt:Image size="32" resid="list-32" />
                    <bt:Image size="80" resid="list-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>convertToList</FunctionName>
                  </Action>
                </Control>
                <Control xsi:type="Button" id="VisualizeEquationButton">
                  <Label resid="Writing.ToEquation.Label" />
                  <Supertip>
                    <Title resid="Writing.ToEquation.Label" />
                    <Description resid="Writing.ToEquation.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="equation-16" />
                    <bt:Image size="32" resid="equation-32" />
                    <bt:Image size="80" resid="equation-80" />
                  </Icon>
                  <Action xsi:type="ExecuteFunction">
                    <FunctionName>convertToEquation</FunctionName>
                  </Action>
                </Control>
              </Group>
              <Group id="WordHelpGroup">
                <Label resid="WordHelpGroup" />
                <Icon>
                  <bt:Image size="16" resid="connect-16" />
                  <bt:Image size="32" resid="connect-32" />
                  <bt:Image size="80" resid="connect-80" />
                </Icon>
                <Control xsi:type="Button" id="HelpPanelButton">
                  <Label resid="Help.Label" />
                  <Supertip>
                    <Title resid="Help.Label" />
                    <Description resid="Help.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="connect-16" />
                    <bt:Image size="32" resid="connect-32" />
                    <bt:Image size="80" resid="connect-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordHelpPanel</TaskpaneId>
                    <SourceLocation resid="HelpChat.Url" />
                  </Action>
                </Control>
              </Group>
              <Label resid="SallySuiteButton.Label" />
            </CustomTab>
          </ExtensionPoint>
        </DesktopFormFactor>
      </Host>
      <Host xsi:type="Presentation">
        <DesktopFormFactor>
          <GetStarted>
            <Title resid="GetStarted.Title" />
            <Description resid="GetStarted.Description" />
            <LearnMoreUrl resid="GetStarted.LearnMoreUrl" />
          </GetStarted>
          <ExtensionPoint xsi:type="PrimaryCommandSurface">
            <CustomTab id="PPTTabHome">
              <Group id="CommandsGroup">
                <Label resid="SallySuiteGroup" />
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16" />
                  <bt:Image size="32" resid="Icon.32x32" />
                  <bt:Image size="80" resid="Icon.80x80" />
                </Icon>
                <Control xsi:type="Button" id="TaskpaneButton">
                  <Label resid="PPTChatButton.Label" />
                  <Supertip>
                    <Title resid="PPTChatButton.Label" />
                    <Description resid="LaunchButton.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="Icon.16x16" />
                    <bt:Image size="32" resid="Icon.32x32" />
                    <bt:Image size="80" resid="Icon.80x80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>PowerPointChatPanel</TaskpaneId>
                    <SourceLocation resid="PPTChat.Url" />
                  </Action>
                </Control>
              </Group>

              <Group id="AgentsGroup">
                <Label resid="OtherAgentsGroup" />
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16" />
                  <bt:Image size="32" resid="Icon.32x32" />
                  <bt:Image size="80" resid="Icon.80x80" />
                </Icon>
                <Control xsi:type="Button" id="DataPanelButton2">
                  <Label resid="Word.Data.Label" />
                  <Supertip>
                    <Title resid="Word.Data.Label" />
                    <Description resid="Word.Data.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="data-16" />
                    <bt:Image size="32" resid="data-32" />
                    <bt:Image size="80" resid="data-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>PowerPointChatPanel</TaskpaneId>
                    <SourceLocation resid="PPTData.Url" />
                  </Action>
                </Control>

                <Control xsi:type="Button" id="ImagePanelButton2">
                  <Label resid="Image.Label" />
                  <Supertip>
                    <Title resid="Image.Label" />
                    <Description resid="Image.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="image-16" />
                    <bt:Image size="32" resid="image-32" />
                    <bt:Image size="80" resid="image-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>PowerPointChatPanel</TaskpaneId>
                    <SourceLocation resid="PPTImage.Url" />
                  </Action>
                </Control>
              </Group>
              <Group id="PPTHelpGroup">
                <Label resid="WordHelpGroup" />
                <Icon>
                  <bt:Image size="16" resid="connect-16" />
                  <bt:Image size="32" resid="connect-32" />
                  <bt:Image size="80" resid="connect-80" />
                </Icon>
                <Control xsi:type="Button" id="HelpPanelButton">
                  <Label resid="Help.Label" />
                  <Supertip>
                    <Title resid="Help.Label" />
                    <Description resid="Help.Tooltip" />
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="connect-16" />
                    <bt:Image size="32" resid="connect-32" />
                    <bt:Image size="80" resid="connect-80" />
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>WordHelpPanel</TaskpaneId>
                    <SourceLocation resid="PPTHelpChat.Url" />
                  </Action>
                </Control>
              </Group>
              <Label resid="SallySuiteButton.Label" />
            </CustomTab>
          </ExtensionPoint>
        </DesktopFormFactor>
      </Host>
    </Hosts>
    <Resources>
      <bt:Images>
        <bt:Image id="Icon.16x16" DefaultValue="{hostname}/office-chat/assets/logo-16.png" />
        <bt:Image id="Icon.32x32" DefaultValue="{hostname}/office-chat/assets/logo-32.png" />
        <bt:Image id="Icon.80x80" DefaultValue="{hostname}/office-chat/assets/logo-80.png" />
        <bt:Image id="shorten-16" DefaultValue="{hostname}/office-chat/assets/icons/shorten-16.png" />
        <bt:Image id="shorten-32" DefaultValue="{hostname}/office-chat/assets/icons/shorten-32.png" />
        <bt:Image id="shorten-80" DefaultValue="{hostname}/office-chat/assets/icons/shorten-80.png" />
        <bt:Image id="expand-16" DefaultValue="{hostname}/office-chat/assets/icons/expand-16.png" />
        <bt:Image id="expand-32" DefaultValue="{hostname}/office-chat/assets/icons/expand-32.png" />
        <bt:Image id="expand-80" DefaultValue="{hostname}/office-chat/assets/icons/expand-80.png" />
        <bt:Image id="continue-16"
          DefaultValue="{hostname}/office-chat/assets/icons/continue-16.png" />
        <bt:Image id="continue-32"
          DefaultValue="{hostname}/office-chat/assets/icons/continue-32.png" />
        <bt:Image id="continue-80"
          DefaultValue="{hostname}/office-chat/assets/icons/continue-80.png" />
        <bt:Image id="summarize-16"
          DefaultValue="{hostname}/office-chat/assets/icons/summarize-16.png" />
        <bt:Image id="summarize-32"
          DefaultValue="{hostname}/office-chat/assets/icons/summarize-32.png" />
        <bt:Image id="summarize-80"
          DefaultValue="{hostname}/office-chat/assets/icons/summarize-80.png" />
        <bt:Image id="spell-16" DefaultValue="{hostname}/office-chat/assets/icons/spell-16.png" />
        <bt:Image id="spell-32" DefaultValue="{hostname}/office-chat/assets/icons/spell-32.png" />
        <bt:Image id="spell-80" DefaultValue="{hostname}/office-chat/assets/icons/spell-80.png" />
        <bt:Image id="grammar-16" DefaultValue="{hostname}/office-chat/assets/icons/grammar-16.png" />
        <bt:Image id="grammar-32" DefaultValue="{hostname}/office-chat/assets/icons/grammar-32.png" />
        <bt:Image id="grammar-80" DefaultValue="{hostname}/office-chat/assets/icons/grammar-80.png" />
        <bt:Image id="quote-16" DefaultValue="{hostname}/office-chat/assets/icons/quote-16.png" />
        <bt:Image id="quote-32" DefaultValue="{hostname}/office-chat/assets/icons/quote-32.png" />
        <bt:Image id="quote-80" DefaultValue="{hostname}/office-chat/assets/icons/quote-80.png" />
        <bt:Image id="remove-comments-16"
          DefaultValue="{hostname}/office-chat/assets/icons/remove-comments-16.png" />
        <bt:Image id="remove-comments-32"
          DefaultValue="{hostname}/office-chat/assets/icons/remove-comments-32.png" />
        <bt:Image id="remove-comments-80"
          DefaultValue="{hostname}/office-chat/assets/icons/remove-comments-80.png" />
        <bt:Image id="paraphrase-16"
          DefaultValue="{hostname}/office-chat/assets/icons/paraphrase-16.png" />
        <bt:Image id="paraphrase-32"
          DefaultValue="{hostname}/office-chat/assets/icons/paraphrase-32.png" />
        <bt:Image id="paraphrase-80"
          DefaultValue="{hostname}/office-chat/assets/icons/paraphrase-80.png" />
        <bt:Image id="list-16" DefaultValue="{hostname}/office-chat/assets/icons/list-16.png" />
        <bt:Image id="list-32" DefaultValue="{hostname}/office-chat/assets/icons/list-32.png" />
        <bt:Image id="list-80" DefaultValue="{hostname}/office-chat/assets/icons/list-80.png" />
        <bt:Image id="table-16" DefaultValue="{hostname}/office-chat/assets/icons/table-16.png" />
        <bt:Image id="table-32" DefaultValue="{hostname}/office-chat/assets/icons/table-32.png" />
        <bt:Image id="table-80" DefaultValue="{hostname}/office-chat/assets/icons/table-80.png" />
        <bt:Image id="flowchart-16"
          DefaultValue="{hostname}/office-chat/assets/icons/flowchart-16.png" />
        <bt:Image id="flowchart-32"
          DefaultValue="{hostname}/office-chat/assets/icons/flowchart-32.png" />
        <bt:Image id="flowchart-80"
          DefaultValue="{hostname}/office-chat/assets/icons/flowchart-80.png" />
        <bt:Image id="equation-16"
          DefaultValue="{hostname}/office-chat/assets/icons/equation-16.png" />
        <bt:Image id="equation-32"
          DefaultValue="{hostname}/office-chat/assets/icons/equation-32.png" />
        <bt:Image id="equation-80"
          DefaultValue="{hostname}/office-chat/assets/icons/equation-80.png" />
        <bt:Image id="make-titles-16"
          DefaultValue="{hostname}/office-chat/assets/icons/make-titles-16.png" />
        <bt:Image id="make-titles-32"
          DefaultValue="{hostname}/office-chat/assets/icons/make-titles-32.png" />
        <bt:Image id="make-titles-80"
          DefaultValue="{hostname}/office-chat/assets/icons/make-titles-80.png" />
        <bt:Image id="connect-16" DefaultValue="{hostname}/office-chat/assets/icons/connect-16.png" />
        <bt:Image id="connect-32" DefaultValue="{hostname}/office-chat/assets/icons/connect-32.png" />
        <bt:Image id="connect-80" DefaultValue="{hostname}/office-chat/assets/icons/connect-80.png" />

        <bt:Image id="vba-16" DefaultValue="{hostname}/office-chat/assets/icons/vba-16.png" />
        <bt:Image id="vba-32" DefaultValue="{hostname}/office-chat/assets/icons/vba-32.png" />
        <bt:Image id="vba-80" DefaultValue="{hostname}/office-chat/assets/icons/vba-80.png" />
        <bt:Image id="jupyter-16" DefaultValue="{hostname}/office-chat/assets/icons/jupyter-16.png" />
        <bt:Image id="jupyter-32" DefaultValue="{hostname}/office-chat/assets/icons/jupyter-32.png" />
        <bt:Image id="jupyter-80" DefaultValue="{hostname}/office-chat/assets/icons/jupyter-80.png" />
        <bt:Image id="translate-16"
          DefaultValue="{hostname}/office-chat/assets/icons/translate-16.png" />
        <bt:Image id="translate-32"
          DefaultValue="{hostname}/office-chat/assets/icons/translate-32.png" />
        <bt:Image id="translate-80"
          DefaultValue="{hostname}/office-chat/assets/icons/translate-80.png" />
        <bt:Image id="steps-16" DefaultValue="{hostname}/office-chat/assets/icons/steps-16.png" />
        <bt:Image id="steps-32" DefaultValue="{hostname}/office-chat/assets/icons/steps-32.png" />
        <bt:Image id="steps-80" DefaultValue="{hostname}/office-chat/assets/icons/steps-80.png" />
        <bt:Image id="openai-16" DefaultValue="{hostname}/office-chat/assets/icons/openai-16.png" />
        <bt:Image id="openai-32" DefaultValue="{hostname}/office-chat/assets/icons/openai-32.png" />
        <bt:Image id="openai-80" DefaultValue="{hostname}/office-chat/assets/icons/openai-80.png" />
        <bt:Image id="paper-16" DefaultValue="{hostname}/office-chat/assets/icons/paper-16.png" />
        <bt:Image id="paper-32" DefaultValue="{hostname}/office-chat/assets/icons/paper-32.png" />
        <bt:Image id="paper-80" DefaultValue="{hostname}/office-chat/assets/icons/paper-80.png" />
        <bt:Image id="refer-16" DefaultValue="{hostname}/office-chat/assets/icons/refer-16.png" />
        <bt:Image id="refer-32" DefaultValue="{hostname}/office-chat/assets/icons/refer-32.png" />
        <bt:Image id="refer-80" DefaultValue="{hostname}/office-chat/assets/icons/refer-80.png" />
        <bt:Image id="formula-16" DefaultValue="{hostname}/office-chat/assets/icons/formula-16.png" />
        <bt:Image id="formula-32" DefaultValue="{hostname}/office-chat/assets/icons/formula-32.png" />
        <bt:Image id="formula-80"
          DefaultValue="{hostname}/office-chat/assets/icons/formula-80.png?a=2" />
        <bt:Image id="equation-numbering-16"
          DefaultValue="{hostname}/office-chat/assets/icons/equation-numbering-16.png" />
        <bt:Image id="equation-numbering-32"
          DefaultValue="{hostname}/office-chat/assets/icons/equation-numbering-32.png" />
        <bt:Image id="equation-numbering-80"
          DefaultValue="{hostname}/office-chat/assets/icons/equation-numbering-80.png" />
        <bt:Image id="flow-16" DefaultValue="{hostname}/office-chat/assets/icons/flow-16.png" />
        <bt:Image id="flow-32" DefaultValue="{hostname}/office-chat/assets/icons/flow-32.png" />
        <bt:Image id="flow-80" DefaultValue="{hostname}/office-chat/assets/icons/flow-80.png" />
        <bt:Image id="plot-16" DefaultValue="{hostname}/office-chat/assets/icons/plot-16.png" />
        <bt:Image id="plot-32" DefaultValue="{hostname}/office-chat/assets/icons/plot-32.png" />
        <bt:Image id="plot-80" DefaultValue="{hostname}/office-chat/assets/icons/plot-80.png" />
        <bt:Image id="data-16" DefaultValue="{hostname}/office-chat/assets/icons/data-16.png" />
        <bt:Image id="data-32" DefaultValue="{hostname}/office-chat/assets/icons/data-32.png" />
        <bt:Image id="data-80" DefaultValue="{hostname}/office-chat/assets/icons/data-80.png" />
        <bt:Image id="image-16" DefaultValue="{hostname}/office-chat/assets/icons/image-16.png" />
        <bt:Image id="image-32" DefaultValue="{hostname}/office-chat/assets/icons/image-32.png" />
        <bt:Image id="image-80" DefaultValue="{hostname}/office-chat/assets/icons/image-80.png" />
        <bt:Image id="format-16" DefaultValue="{hostname}/office-chat/assets/icons/format-16.png" />
        <bt:Image id="format-32" DefaultValue="{hostname}/office-chat/assets/icons/format-32.png" />
        <bt:Image id="format-80" DefaultValue="{hostname}/office-chat/assets/icons/format-80.png" />

        <bt:Image id="latex-16" DefaultValue="{hostname}/office-chat/assets/icons/latex-16.png" />
        <bt:Image id="latex-32" DefaultValue="{hostname}/office-chat/assets/icons/latex-32.png" />
        <bt:Image id="latex-80" DefaultValue="{hostname}/office-chat/assets/icons/latex-80.png" />
        <bt:Image id="mark-16" DefaultValue="{hostname}/office-chat/assets/icons/mark-16.png" />
        <bt:Image id="mark-32" DefaultValue="{hostname}/office-chat/assets/icons/mark-32.png" />
        <bt:Image id="mark-80" DefaultValue="{hostname}/office-chat/assets/icons/mark-80.png" />
      </bt:Images>
      <bt:Urls>
        <bt:Url id="Functions.Script.Url"
          DefaultValue="{hostname}/office-chat/functions/functions.js" />
        <bt:Url id="Functions.Metadata.Url"
          DefaultValue="{hostname}/office-chat/functions/functions.json" />
        <bt:Url id="Functions.LearnMore.Url"
          DefaultValue="https://www.sally.bot/guide/custom-functions" />
        <bt:Url id="Functions.Page.Url" DefaultValue="{hostname}/office-chat/functions/index.html" />
        <bt:Url id="GetStarted.LearnMoreUrl" DefaultValue="https://www.sally.bot" />
        <bt:Url id="SheetChat.Url"
          DefaultValue="{hostname}/office-chat/sheet-chat/index.html?agent=sally" />
        <bt:Url id="Python.Url"
          DefaultValue="{hostname}/office-chat/sheet-chat/index.html?agent=python" />

        <bt:Url id="Vba.Url" DefaultValue="{hostname}/office-chat/sheet-chat/index.html?agent=vba" />
        <bt:Url id="SheetTranslate.Url"
          DefaultValue="{hostname}/office-chat/sheet-chat/index.html?agent=translate" />
        <bt:Url id="SheetGenerate.Url"
          DefaultValue="{hostname}/office-chat/sheet-chat/index.html?agent=intelligent" />
        <bt:Url id="SheetImage.Url"
          DefaultValue="{hostname}/office-chat/sheet-chat/index.html?agent=vision" />
        <bt:Url id="SheetFormula.Url"
          DefaultValue="{hostname}/office-chat/sheet-chat/index.html?agent=function" />
        <bt:Url id="SheetHelpChat.Url"
          DefaultValue="{hostname}/office-chat/sheet-chat/index.html?agent=eric" />
        <bt:Url id="Jupyter.Url" DefaultValue="{hostname}/office-chat/jupyter/index.html" />
        <bt:Url id="WordChat.Url"
          DefaultValue="{hostname}/office-chat/doc-chat/index.html?agent=sally" />
        <bt:Url id="DocCommands.Url" DefaultValue="{hostname}/office-chat/doc-commands/index.html" />
        <bt:Url id="PPTChat.Url"
          DefaultValue="{hostname}/office-chat/slide-chat/index.html?agent=sally" />

        <bt:Url id="PPTImage.Url"
          DefaultValue="{hostname}/office-chat/slide-chat/index.html?agent=vision" />

        <bt:Url id="PPTData.Url"
          DefaultValue="{hostname}/office-chat/slide-chat/index.html?agent=python" />
        <bt:Url id="PPTHelpChat.Url"
          DefaultValue="{hostname}/office-chat/slide-chat/index.html?agent=eric" />
        <bt:Url id="WordReferences.Url" DefaultValue="{hostname}/office-chat/references/index.html" />
        <bt:Url id="HelpChat.Url"
          DefaultValue="{hostname}/office-chat/doc-chat/index.html?agent=eric" />
        <bt:Url id="Formula.Url"
          DefaultValue="{hostname}/office-chat/doc-chat/index.html?agent=formula" />
        <bt:Url id="FormulaNumbering.Url"
          DefaultValue="{hostname}/office-chat/formula-numbering/index.html" />
        <bt:Url id="Paper.Url" DefaultValue="{hostname}/office-chat/doc-chat/index.html?agent=paper" />
        <bt:Url id="Image.Url"
          DefaultValue="{hostname}/office-chat/doc-chat/index.html?agent=vision" />
        <bt:Url id="Format.Url" DefaultValue="{hostname}/office-chat/ai-format/index.html" />
        <bt:Url id="Flow.Url"
          DefaultValue="{hostname}/office-chat/doc-chat/index.html?agent=uml" />
        <bt:Url id="Plot.Url" DefaultValue="{hostname}/office-chat/doc-chat/index.html?agent=plot" />
        <bt:Url id="Data.Url" DefaultValue="{hostname}/office-chat/doc-chat/index.html?agent=python" />
        <bt:Url id="Latex.Url" DefaultValue="{hostname}/office-chat/latex/index.html/" />
        <bt:Url id="MarkToWord.Url" DefaultValue="{hostname}/office-chat/mark-to-word/index.html/" />
      </bt:Urls>
      <bt:ShortStrings>
        <bt:String id="Functions.Namespace" DefaultValue="SL" />
        <bt:String id="GetStarted.Title" DefaultValue="Get started with your Sally Suite!">
          <bt:Override Locale="zh-cn" Value="开始使用您的Sally Office套件！" />
          <bt:Override Locale="ja-jp" Value="Sally Officeスイートを始めましょう！" />
          <bt:Override Locale="es-es" Value="Comience con su Sally Suite!" />
          <bt:Override Locale="fr-fr" Value="Commencez avec votre Sally Suite !" />
          <bt:Override Locale="ru-ru" Value="Начните работу с Sally Suite!" />
          <bt:Override Locale="ko-kr" Value="Sally Suite를 시작하세요!" />
          <bt:Override Locale="vi-vn" Value="Bắt đầu với Sally Suite của bạn!" />
          <bt:Override Locale="de-de" Value="Starten Sie mit Ihrer Sally Suite!" />
          <bt:Override Locale="ar-sa" Value="ابدأ مع Sally Suite الخاصة بك!" />
        </bt:String>
        <bt:String id="SallySuiteGroup" DefaultValue="Sally Suite" />
        <bt:String id="OtherAgentsGroup" DefaultValue="Other Agents">
          <bt:Override Locale="zh-cn" Value="其他助手" />
          <bt:Override Locale="ja-jp" Value="その他のアシスタント" />
          <bt:Override Locale="es-es" Value="Otros asistentes" />
          <bt:Override Locale="fr-fr" Value="Autres agents" />
          <bt:Override Locale="ru-ru" Value="Другие помощники" />
          <bt:Override Locale="ko-kr" Value="다른 도우미" />
          <bt:Override Locale="vi-vn" Value="Các trợ lý khác" />
          <bt:Override Locale="de-de" Value="Andere Assistenten" />
          <bt:Override Locale="ar-sa" Value="وكلاء آخرون" />
        </bt:String>
        <bt:String id="WordPaperGroup" DefaultValue="Academic Writing">
          <bt:Override Locale="zh-cn" Value="论文" />
          <bt:Override Locale="ja-jp" Value="論文" />
          <bt:Override Locale="es-es" Value="Artículo" />
          <bt:Override Locale="fr-fr" Value="Article" />
          <bt:Override Locale="ru-ru" Value="Статья" />
          <bt:Override Locale="ko-kr" Value="논문" />
          <bt:Override Locale="vi-vn" Value="Bài báo" />
          <bt:Override Locale="de-de" Value="Artikel" />
          <bt:Override Locale="ar-sa" Value="مقالة" />
        </bt:String>
        <bt:String id="WordWritingGroup" DefaultValue="Writing">
          <bt:Override Locale="zh-cn" Value="写作" />
          <bt:Override Locale="ja-jp" Value="執筆" />
          <bt:Override Locale="es-es" Value="Escritura" />
          <bt:Override Locale="fr-fr" Value="Écriture" />
          <bt:Override Locale="ru-ru" Value="Написание" />
          <bt:Override Locale="ko-kr" Value="글쓰기" />
          <bt:Override Locale="vi-vn" Value="Viết lách" />
          <bt:Override Locale="de-de" Value="Schreiben" />
          <bt:Override Locale="ar-sa" Value="الكتابة" />
        </bt:String>
        <bt:String id="WordReviewGroup" DefaultValue="Review">
          <bt:Override Locale="zh-cn" Value="审阅" />
          <bt:Override Locale="ja-jp" Value="レビュー" />
          <bt:Override Locale="es-es" Value="Revisión" />
          <bt:Override Locale="fr-fr" Value="Révision" />
          <bt:Override Locale="ru-ru" Value="Рецензирование" />
          <bt:Override Locale="ko-kr" Value="검토" />
          <bt:Override Locale="vi-vn" Value="Xem xét" />
          <bt:Override Locale="de-de" Value="Überprüfung" />
          <bt:Override Locale="ar-sa" Value="مراجعة" />
        </bt:String>
        <bt:String id="TextTransformGroup" DefaultValue="Text Transform">
          <bt:Override Locale="zh-cn" Value="文本转换" />
          <bt:Override Locale="ja-jp" Value="テキスト変換" />
          <bt:Override Locale="es-es" Value="Transformación de texto" />
          <bt:Override Locale="fr-fr" Value="Transformation de texte" />
          <bt:Override Locale="ru-ru" Value="Преобразование текста" />
          <bt:Override Locale="ko-kr" Value="텍스트 변환" />
          <bt:Override Locale="vi-vn" Value="Chuyển đổi văn bản" />
          <bt:Override Locale="de-de" Value="Texttransformation" />
          <bt:Override Locale="ar-sa" Value="تحويل النص" />
        </bt:String>

        <bt:String id="WordDataGroup" DefaultValue="Data Analysis">
          <bt:Override Locale="zh-cn" Value="数据分析" />
          <bt:Override Locale="ja-jp" Value="データ分析" />
          <bt:Override Locale="es-es" Value="Análisis de datos" />
          <bt:Override Locale="fr-fr" Value="Analyse de données" />
          <bt:Override Locale="ru-ru" Value="Анализ данных" />
          <bt:Override Locale="ko-kr" Value="데이터 분석" />
          <bt:Override Locale="vi-vn" Value="Phân tích dữ liệu" />
          <bt:Override Locale="de-de" Value="Datenanalyse" />
          <bt:Override Locale="ar-sa" Value="تحليل البيانات" />
        </bt:String>


        <bt:String id="ImageScanner" DefaultValue="Image Scanner">
          <bt:Override Locale="zh-cn" Value="图像扫描" />
          <bt:Override Locale="ja-jp" Value="画像スキャナー" />
          <bt:Override Locale="es-es" Value="Escáner de imágenes" />
          <bt:Override Locale="fr-fr" Value="Scanneur d'images" />
          <bt:Override Locale="ru-ru" Value="Сканер изображений" />
          <bt:Override Locale="ko-kr" Value="이미지 스캐너" />
          <bt:Override Locale="vi-vn" Value="Máy quét hình ảnh" />
          <bt:Override Locale="de-de" Value="Bildscanner" />
          <bt:Override Locale="ar-sa" Value="ماسح الصور" />
        </bt:String>

        <bt:String id="WordHelpGroup" DefaultValue="Help">
          <bt:Override Locale="zh-cn" Value="帮助" />
          <bt:Override Locale="ja-jp" Value="ヘルプ" />
          <bt:Override Locale="es-es" Value="Ayuda" />
          <bt:Override Locale="fr-fr" Value="Aide" />
          <bt:Override Locale="ru-ru" Value="Справка" />
          <bt:Override Locale="ko-kr" Value="도움말" />
          <bt:Override Locale="vi-vn" Value="Trợ giúp" />
          <bt:Override Locale="de-de" Value="Hilfe" />
          <bt:Override Locale="ar-sa" Value="مساعدة" />
        </bt:String>
        <bt:String id="SheetChatButton.Label" DefaultValue="Sally">
          <bt:Override Locale="zh-cn" Value="Sally" />
        </bt:String>
        <bt:String id="DataAnalysis.Label" DefaultValue="Data Analysis">
          <bt:Override Locale="zh-cn" Value="数据分析" />
          <bt:Override Locale="ja-jp" Value="データ分析" />
          <bt:Override Locale="es-es" Value="Análisis de datos" />
          <bt:Override Locale="fr-fr" Value="Analyse de données" />
          <bt:Override Locale="ru-ru" Value="Анализ данных" />
          <bt:Override Locale="ko-kr" Value="데이터 분석" />
          <bt:Override Locale="vi-vn" Value="Phân tích dữ liệu" />
          <bt:Override Locale="de-de" Value="Datenanalyse" />
          <bt:Override Locale="ar-sa" Value="تحليل البيانات" />
        </bt:String>

        <bt:String id="SheetTranslate.Label" DefaultValue="Translate by Row">
          <bt:Override Locale="zh-cn" Value="按行翻译" />
          <bt:Override Locale="ja-jp" Value="行ごとに翻訳" />
          <bt:Override Locale="es-es" Value="Traducir por fila" />
          <bt:Override Locale="fr-fr" Value="Traduire par ligne" />
          <bt:Override Locale="ru-ru" Value="Перевод по строкам" />
          <bt:Override Locale="ko-kr" Value="행별 번역" />
          <bt:Override Locale="vi-vn" Value="Dịch theo hàng" />
          <bt:Override Locale="de-de" Value="Zeilenweise übersetzen" />
          <bt:Override Locale="ar-sa" Value="الترجمة حسب الصف" />
        </bt:String>

        <bt:String id="SheetGenerate.Label" DefaultValue="Generate by Row">
          <bt:Override Locale="zh-cn" Value="按行生成" />
          <bt:Override Locale="ja-jp" Value="行ごとに生成" />
          <bt:Override Locale="es-es" Value="Generar por fila" />
          <bt:Override Locale="fr-fr" Value="Générer par ligne" />
          <bt:Override Locale="ru-ru" Value="Генерация по строкам" />
          <bt:Override Locale="ko-kr" Value="행별 생성" />
          <bt:Override Locale="vi-vn" Value="Tạo theo hàng" />
          <bt:Override Locale="de-de" Value="Zeilenweise generieren" />
          <bt:Override Locale="ar-sa" Value="إنشاء حسب الصف" />
        </bt:String>


        <bt:String id="Vba.Label" DefaultValue="VBA Assistant">
          <bt:Override Locale="zh-cn" Value="VBA助手" />
          <bt:Override Locale="ja-jp" Value="VBAアシスタント" />
          <bt:Override Locale="es-es" Value="Asistente de VBA" />
          <bt:Override Locale="fr-fr" Value="Assistant VBA" />
          <bt:Override Locale="ru-ru" Value="VBA-ассистент" />
          <bt:Override Locale="ko-kr" Value="VBA 도우미" />
          <bt:Override Locale="vi-vn" Value="Trợ lý VBA" />
          <bt:Override Locale="de-de" Value="VBA-Assistent" />
          <bt:Override Locale="ar-sa" Value="مساعد VBA" />
        </bt:String>
        <bt:String id="Jupyter.Label" DefaultValue="Analysis Notes">
          <bt:Override Locale="zh-cn" Value="分析笔记" />
          <bt:Override Locale="ja-jp" Value="分析ノート" />
          <bt:Override Locale="es-es" Value="Notas de análisis" />
          <bt:Override Locale="fr-fr" Value="Notes d'analyse" />
          <bt:Override Locale="ru-ru" Value="Заметки анализа" />
          <bt:Override Locale="ko-kr" Value="분석 노트" />
          <bt:Override Locale="vi-vn" Value="Ghi chú phân tích" />
          <bt:Override Locale="de-de" Value="Analysenotizen" />
          <bt:Override Locale="ar-sa" Value="ملاحظات التحليل" />
        </bt:String>

        <bt:String id="SheetFormula.Label" DefaultValue="Generate Formula">
          <bt:Override Locale="zh-cn" Value="生成公式" />
          <bt:Override Locale="ja-jp" Value="数式を生成" />
          <bt:Override Locale="es-es" Value="Generar fórmula" />
          <bt:Override Locale="fr-fr" Value="Générer une formule" />
          <bt:Override Locale="ru-ru" Value="Создать формулу" />
          <bt:Override Locale="ko-kr" Value="수식 생성" />
          <bt:Override Locale="vi-vn" Value="Tạo công thức" />
          <bt:Override Locale="de-de" Value="Formel erstellen" />
          <bt:Override Locale="ar-sa" Value="إنشاء صيغة" />
        </bt:String>

        <bt:String id="Functions.Label" DefaultValue="GPT Formulas">
          <bt:Override Locale="zh-cn" Value="GPT公式" />
          <bt:Override Locale="ja-jp" Value="GPT数式" />
          <bt:Override Locale="es-es" Value="Fórmulas GPT" />
          <bt:Override Locale="fr-fr" Value="Formules GPT" />
          <bt:Override Locale="ru-ru" Value="Формулы GPT" />
          <bt:Override Locale="ko-kr" Value="GPT 수식" />
          <bt:Override Locale="vi-vn" Value="Công thức GPT" />
          <bt:Override Locale="de-de" Value="GPT-Formeln" />
          <bt:Override Locale="ar-sa" Value="صيغ GPT" />
        </bt:String>

        <bt:String id="WordChatGroup" DefaultValue="Word Assistant">
          <bt:Override Locale="zh-cn" Value="Word助手" />
          <bt:Override Locale="ja-jp" Value="Wordアシスタント" />
          <bt:Override Locale="es-es" Value="Asistente de Word" />
          <bt:Override Locale="fr-fr" Value="Assistant Word" />
          <bt:Override Locale="ru-ru" Value="Помощник Word" />
          <bt:Override Locale="ko-kr" Value="Word 도우미" />
          <bt:Override Locale="vi-vn" Value="Trợ lý Word" />
          <bt:Override Locale="de-de" Value="Word-Assistent" />
          <bt:Override Locale="ar-sa" Value="مساعد Word" />
        </bt:String>
        <bt:String id="WordChatButton.Label" DefaultValue="Sally">
          <bt:Override Locale="zh-cn" Value="Sally" />
        </bt:String>
        <bt:String id="PPTChatButton.Label" DefaultValue="Sally">
          <bt:Override Locale="zh-cn" Value="Sally" />
        </bt:String>
        <bt:String id="ShorterButton.Label" DefaultValue="Make shorter">
          <bt:Override Locale="zh-cn" Value="缩写" />
          <bt:Override Locale="ja-jp" Value="短くする" />
          <bt:Override Locale="es-es" Value="Acortar" />
          <bt:Override Locale="fr-fr" Value="Raccourcir" />
          <bt:Override Locale="ru-ru" Value="Сократить" />
          <bt:Override Locale="ko-kr" Value="줄이기" />
          <bt:Override Locale="vi-vn" Value="Rút gọn" />
          <bt:Override Locale="de-de" Value="Kürzen" />
          <bt:Override Locale="ar-sa" Value="اختصار" />
        </bt:String>

        <bt:String id="SallySuiteButton.Label" DefaultValue="Sally" />
        <bt:String id="Writing.Makelonger.Label" DefaultValue="Expand">
          <bt:Override Locale="zh-cn" Value="扩写" />
          <bt:Override Locale="ja-jp" Value="拡張する" />
          <bt:Override Locale="es-es" Value="Ampliar" />
          <bt:Override Locale="fr-fr" Value="Développer" />
          <bt:Override Locale="ru-ru" Value="Расширить" />
          <bt:Override Locale="ko-kr" Value="확장하기" />
          <bt:Override Locale="vi-vn" Value="Mở rộng" />
          <bt:Override Locale="de-de" Value="Erweitern" />
          <bt:Override Locale="ar-sa" Value="توسيع" />
        </bt:String>

        <bt:String id="Writing.MakeShorter.Label" DefaultValue="Shorten">
          <bt:Override Locale="zh-cn" Value="缩写" />
          <bt:Override Locale="ja-jp" Value="短縮する" />
          <bt:Override Locale="es-es" Value="Acortar" />
          <bt:Override Locale="fr-fr" Value="Raccourcir" />
          <bt:Override Locale="ru-ru" Value="Сократить" />
          <bt:Override Locale="ko-kr" Value="줄이기" />
          <bt:Override Locale="vi-vn" Value="Rút gọn" />
          <bt:Override Locale="de-de" Value="Kürzen" />
          <bt:Override Locale="ar-sa" Value="تقصير" />
        </bt:String>

        <bt:String id="Writing.Summarize.Label" DefaultValue="Summarize">
          <bt:Override Locale="zh-cn" Value="总结" />
          <bt:Override Locale="ja-jp" Value="要約" />
          <bt:Override Locale="es-es" Value="Resumir" />
          <bt:Override Locale="fr-fr" Value="Résumer" />
          <bt:Override Locale="ru-ru" Value="Резюмировать" />
          <bt:Override Locale="ko-kr" Value="요약" />
          <bt:Override Locale="vi-vn" Value="Tóm tắt" />
          <bt:Override Locale="de-de" Value="Zusammenfassen" />
          <bt:Override Locale="ar-sa" Value="تلخيص" />
        </bt:String>

        <bt:String id="Writing.Spell.Label" DefaultValue="Spelling Check">
          <bt:Override Locale="zh-cn" Value="拼写检查" />
          <bt:Override Locale="ja-jp" Value="スペルチェック" />
          <bt:Override Locale="es-es" Value="Revisión ortográfica" />
          <bt:Override Locale="fr-fr" Value="Vérification orthographique" />
          <bt:Override Locale="ru-ru" Value="Проверка орфографии" />
          <bt:Override Locale="ko-kr" Value="맞춤법 검사" />
          <bt:Override Locale="vi-vn" Value="Kiểm tra chính tả" />
          <bt:Override Locale="de-de" Value="Rechtschreibprüfung" />
          <bt:Override Locale="ar-sa" Value="تدقيق إملائي" />
        </bt:String>
        <bt:String id="Writing.Grammar.Label" DefaultValue="Spelling &amp; Grammar">
          <bt:Override Locale="zh-cn" Value="拼写和语法" />
          <bt:Override Locale="ja-jp" Value="スペルと文法" />
          <bt:Override Locale="es-es" Value="Ortografía y gramática" />
          <bt:Override Locale="fr-fr" Value="Orthographe et grammaire" />
          <bt:Override Locale="ru-ru" Value="Правописание и грамматика" />
          <bt:Override Locale="ko-kr" Value="철자 및 문법" />
          <bt:Override Locale="vi-vn" Value="Chính tả &amp; ngữ pháp" />
          <bt:Override Locale="de-de" Value="Rechtschreibung &amp; Grammatik" />
          <bt:Override Locale="ar-sa" Value="التدقيق الإملائي والنحوي" />
        </bt:String>

        <bt:String id="Writing.Citation.Label" DefaultValue="Add Citation">
          <bt:Override Locale="zh-cn" Value="添加引用" />
          <bt:Override Locale="ja-jp" Value="引用を追加" />
          <bt:Override Locale="es-es" Value="Agregar cita" />
          <bt:Override Locale="fr-fr" Value="Ajouter une citation" />
          <bt:Override Locale="ru-ru" Value="Добавить цитату" />
          <bt:Override Locale="ko-kr" Value="인용 추가" />
          <bt:Override Locale="vi-vn" Value="Thêm trích dẫn" />
          <bt:Override Locale="de-de" Value="Zitat hinzufügen" />
          <bt:Override Locale="ar-sa" Value="إضافة اقتباس" />
        </bt:String>

        <bt:String id="Writing.RemoveComments.Label" DefaultValue="Remove Comments">
          <bt:Override Locale="zh-cn" Value="删除评论" />
          <bt:Override Locale="ja-jp" Value="コメントを削除" />
          <bt:Override Locale="es-es" Value="Eliminar comentarios" />
          <bt:Override Locale="fr-fr" Value="Supprimer les commentaires" />
          <bt:Override Locale="ru-ru" Value="Удалить комментарии" />
          <bt:Override Locale="ko-kr" Value="댓글 삭제" />
          <bt:Override Locale="vi-vn" Value="Xóa nhận xét" />
          <bt:Override Locale="de-de" Value="Kommentare entfernen" />
          <bt:Override Locale="ar-sa" Value="إزالة التعليقات" />
        </bt:String>

        <bt:String id="Writing.ContinueWriting.Label" DefaultValue="Continue Writing">
          <bt:Override Locale="zh-cn" Value="续写" />
          <bt:Override Locale="ja-jp" Value="書き続ける" />
          <bt:Override Locale="es-es" Value="Continuar escribiendo" />
          <bt:Override Locale="fr-fr" Value="Continuer à écrire" />
          <bt:Override Locale="ru-ru" Value="Продолжить писать" />
          <bt:Override Locale="ko-kr" Value="계속 작성" />
          <bt:Override Locale="vi-vn" Value="Tiếp tục viết" />
          <bt:Override Locale="de-de" Value="Weiter schreiben" />
          <bt:Override Locale="ar-sa" Value="متابعة الكتابة" />
        </bt:String>

        <bt:String id="Writing.MakeTitles.Label" DefaultValue="Make Titles">
          <bt:Override Locale="zh-cn" Value="生成标题" />
          <bt:Override Locale="ja-jp" Value="タイトルを作成" />
          <bt:Override Locale="es-es" Value="Crear títulos" />
          <bt:Override Locale="fr-fr" Value="Créer des titres" />
          <bt:Override Locale="ru-ru" Value="Создать заголовки" />
          <bt:Override Locale="ko-kr" Value="제목 만들기" />
          <bt:Override Locale="vi-vn" Value="Tạo tiêu đề" />
          <bt:Override Locale="de-de" Value="Titel erstellen" />
          <bt:Override Locale="ar-sa" Value="إنشاء العناوين" />
        </bt:String>
        <bt:String id="Writing.Paraphrase.Label" DefaultValue="Paraphrase">
          <bt:Override Locale="zh-cn" Value="改写" />
          <bt:Override Locale="ja-jp" Value="言い換え" />
          <bt:Override Locale="es-es" Value="Parafrasear" />
          <bt:Override Locale="fr-fr" Value="Paraphraser" />
          <bt:Override Locale="ru-ru" Value="Перефразировать" />
          <bt:Override Locale="ko-kr" Value="바꿔 말하기" />
          <bt:Override Locale="vi-vn" Value="Diễn đạt lại" />
          <bt:Override Locale="de-de" Value="Umformulieren" />
          <bt:Override Locale="ar-sa" Value="إعادة صياغة" />
        </bt:String>

        <bt:String id="Writing.ToList.Label" DefaultValue="To List">
          <bt:Override Locale="zh-cn" Value="转为列表" />
          <bt:Override Locale="ja-jp" Value="リストに変換" />
          <bt:Override Locale="es-es" Value="Convertir a lista" />
          <bt:Override Locale="fr-fr" Value="Convertir en liste" />
          <bt:Override Locale="ru-ru" Value="В список" />
          <bt:Override Locale="ko-kr" Value="목록으로 변환" />
          <bt:Override Locale="vi-vn" Value="Chuyển thành danh sách" />
          <bt:Override Locale="de-de" Value="In Liste umwandeln" />
          <bt:Override Locale="ar-sa" Value="تحويل إلى قائمة" />
        </bt:String>

        <bt:String id="Writing.ToTable.Label" DefaultValue="Convert to Table">
          <bt:Override Locale="zh-cn" Value="转换为表格" />
          <bt:Override Locale="ja-jp" Value="表に変換" />
          <bt:Override Locale="es-es" Value="Convertir a tabla" />
          <bt:Override Locale="fr-fr" Value="Convertir en tableau" />
          <bt:Override Locale="ru-ru" Value="Преобразовать в таблицу" />
          <bt:Override Locale="ko-kr" Value="표로 변환" />
          <bt:Override Locale="vi-vn" Value="Chuyển thành bảng" />
          <bt:Override Locale="de-de" Value="In Tabelle umwandeln" />
          <bt:Override Locale="ar-sa" Value="تحويل إلى جدول" />
        </bt:String>

        <bt:String id="Writing.ToFlowchart.Label" DefaultValue="To Flowchart">
          <bt:Override Locale="zh-cn" Value="转为流程图" />
          <bt:Override Locale="ja-jp" Value="フローチャートに変換" />
          <bt:Override Locale="es-es" Value="A diagrama de flujo" />
          <bt:Override Locale="fr-fr" Value="En organigramme" />
          <bt:Override Locale="ru-ru" Value="В блок-схему" />
          <bt:Override Locale="ko-kr" Value="순서도로 변환" />
          <bt:Override Locale="vi-vn" Value="Thành lưu đồ" />
          <bt:Override Locale="de-de" Value="In Flussdiagramm umwandeln" />
          <bt:Override Locale="ar-sa" Value="إلى مخطط تدفق" />
        </bt:String>

        <bt:String id="Writing.ToEquation.Label" DefaultValue="To Formula">
          <bt:Override Locale="zh-cn" Value="转为公式" />
          <bt:Override Locale="ja-jp" Value="数式に変換" />
          <bt:Override Locale="es-es" Value="A fórmula" />
          <bt:Override Locale="fr-fr" Value="En formule" />
          <bt:Override Locale="ru-ru" Value="В формулу" />
          <bt:Override Locale="ko-kr" Value="수식으로 변환" />
          <bt:Override Locale="vi-vn" Value="Thành công thức" />
          <bt:Override Locale="de-de" Value="In Formel umwandeln" />
          <bt:Override Locale="ar-sa" Value="إلى صيغة" />
        </bt:String>

        <bt:String id="Word.Paper.Label" DefaultValue="PaperWise">
          <bt:Override Locale="zh-cn" Value="论文助手" />
          <bt:Override Locale="ja-jp" Value="論文アシスタント" />
          <bt:Override Locale="es-es" Value="Asistente de documentos" />
          <bt:Override Locale="fr-fr" Value="Assistant de rédaction" />
          <bt:Override Locale="ru-ru" Value="Помощник по документам" />
          <bt:Override Locale="ko-kr" Value="논문 도우미" />
          <bt:Override Locale="vi-vn" Value="Trợ lý viết bài" />
          <bt:Override Locale="de-de" Value="Dokumentenassistent" />
          <bt:Override Locale="ar-sa" Value="مساعد البحث العلمي" />
        </bt:String>

        <bt:String id="Word.Refer.Label" DefaultValue="References">
          <bt:Override Locale="zh-cn" Value="参考文献" />
          <bt:Override Locale="ja-jp" Value="参考文献" />
          <bt:Override Locale="es-es" Value="Referencias" />
          <bt:Override Locale="fr-fr" Value="Références" />
          <bt:Override Locale="ru-ru" Value="Ссылки" />
          <bt:Override Locale="ko-kr" Value="참조" />
          <bt:Override Locale="vi-vn" Value="Tài liệu tham khảo" />
          <bt:Override Locale="de-de" Value="Referenzen" />
          <bt:Override Locale="ar-sa" Value="المراجع" />
        </bt:String>


        <bt:String id="Word.EquationNumbering.Label" DefaultValue="Equation Numbering">
          <bt:Override Locale="zh-cn" Value="公式编号" />
          <bt:Override Locale="ja-jp" Value="数式番号" />
          <bt:Override Locale="es-es" Value="Numeración de ecuaciones" />
          <bt:Override Locale="fr-fr" Value="Numéro d'équation" />
          <bt:Override Locale="ru-ru" Value="Номер формулы" />
          <bt:Override Locale="ko-kr" Value="수식 번호" />
          <bt:Override Locale="vi-vn" Value="Đánh số công thức" />
          <bt:Override Locale="de-de" Value="Formelnummer" />
          <bt:Override Locale="ar-sa" Value="رقم المعادلة" />
        </bt:String>

        <bt:String id="Word.Info.Label" DefaultValue="Infographic">
          <bt:Override Locale="zh-cn" Value="信息图" />
          <bt:Override Locale="ja-jp" Value="インフォグラフィック" />
          <bt:Override Locale="es-es" Value="Infografía" />
          <bt:Override Locale="fr-fr" Value="Infographie" />
          <bt:Override Locale="ru-ru" Value="Инфографика" />
          <bt:Override Locale="ko-kr" Value="인포그래픽" />
          <bt:Override Locale="vi-vn" Value="Đồ họa thông tin" />
          <bt:Override Locale="de-de" Value="Infografik" />
          <bt:Override Locale="ar-sa" Value="مخطط معلومات" />
        </bt:String>


        <bt:String id="Word.Plot.Label" DefaultValue="Research Plots">
          <bt:Override Locale="zh-cn" Value="科研图表" />
          <bt:Override Locale="ja-jp" Value="研究プロット" />
          <bt:Override Locale="es-es" Value="Gráficos de investigación" />
          <bt:Override Locale="fr-fr" Value="Graphiques de recherche" />
          <bt:Override Locale="ru-ru" Value="Научные графики" />
          <bt:Override Locale="ko-kr" Value="연구 플롯" />
          <bt:Override Locale="vi-vn" Value="Biểu đồ nghiên cứu" />
          <bt:Override Locale="de-de" Value="Forschungsdiagramme" />
          <bt:Override Locale="ar-sa" Value="مخططات البحث" />
        </bt:String>

        <bt:String id="Word.Data.Label" DefaultValue="Data Analysis">
          <bt:Override Locale="zh-cn" Value="数据分析" />
          <bt:Override Locale="ja-jp" Value="データ分析" />
          <bt:Override Locale="es-es" Value="Análisis de datos" />
          <bt:Override Locale="fr-fr" Value="Analyse de données" />
          <bt:Override Locale="ru-ru" Value="Анализ данных" />
          <bt:Override Locale="ko-kr" Value="데이터 분석" />
          <bt:Override Locale="vi-vn" Value="Phân tích dữ liệu" />
          <bt:Override Locale="de-de" Value="Datenanalyse" />
          <bt:Override Locale="ar-sa" Value="تحليل البيانات" />
        </bt:String>

        <bt:String id="Image.Label" DefaultValue="Image Scanner">
          <bt:Override Locale="zh-cn" Value="图像扫描器" />
          <bt:Override Locale="ja-jp" Value="画像スキャナー" />
          <bt:Override Locale="es-es" Value="Escáner de imágenes" />
          <bt:Override Locale="fr-fr" Value="Scanner d'image" />
          <bt:Override Locale="ru-ru" Value="Сканер изображений" />
          <bt:Override Locale="ko-kr" Value="이미지 스캐너" />
          <bt:Override Locale="vi-vn" Value="Máy quét hình ảnh" />
          <bt:Override Locale="de-de" Value="Bildscanner" />
          <bt:Override Locale="ar-sa" Value="ماسح الصور" />
        </bt:String>

        <bt:String id="Format.Label" DefaultValue="Smart Formatting">
          <bt:Override Locale="zh-cn" Value="智能排版" />
          <bt:Override Locale="ja-jp" Value="スマート書式設定" />
          <bt:Override Locale="es-es" Value="Formato inteligente" />
          <bt:Override Locale="fr-fr" Value="Mise en forme intelligente" />
          <bt:Override Locale="ru-ru" Value="Умное форматирование" />
          <bt:Override Locale="ko-kr" Value="스마트 서식 지정" />
          <bt:Override Locale="vi-vn" Value="Định dạng thông minh" />
          <bt:Override Locale="de-de" Value="Intelligente Formatierung" />
          <bt:Override Locale="ar-sa" Value="تنسيق ذكي" />
        </bt:String>

        <bt:String id="Word.Latex.Label" DefaultValue="LaTeX to Word">
          <bt:Override Locale="zh-cn" Value="LaTeX 转 Word" />
          <bt:Override Locale="ja-jp" Value="LaTeX から Word へ変換" />
          <bt:Override Locale="es-es" Value="LaTeX a Word" />
          <bt:Override Locale="fr-fr" Value="LaTeX vers Word" />
          <bt:Override Locale="ru-ru" Value="LaTeX в Word" />
          <bt:Override Locale="ko-kr" Value="LaTeX에서 Word로" />
          <bt:Override Locale="vi-vn" Value="LaTeX sang Word" />
          <bt:Override Locale="de-de" Value="LaTeX zu Word" />
          <bt:Override Locale="ar-sa" Value="تحويل LaTeX إلى Word" />
        </bt:String>

        <bt:String id="Word.MarkToWord.Label" DefaultValue="Markdown to Word">
          <bt:Override Locale="zh-cn" Value="Markdown 转 Word" />
          <bt:Override Locale="ja-jp" Value="Markdown から Word へ変換" />
          <bt:Override Locale="es-es" Value="Markdown a Word" />
          <bt:Override Locale="fr-fr" Value="Markdown vers Word" />
          <bt:Override Locale="ru-ru" Value="Markdown в Word" />
          <bt:Override Locale="ko-kr" Value="Markdown에서 Word로" />
          <bt:Override Locale="vi-vn" Value="Markdown sang Word" />
          <bt:Override Locale="de-de" Value="Markdown zu Word" />
          <bt:Override Locale="ar-sa" Value="تحويل Markdown إلى Word" />
        </bt:String>

        <bt:String id="Help.Label" DefaultValue="Help">
          <bt:Override Locale="zh-cn" Value="帮助" />
          <bt:Override Locale="ja-jp" Value="ヘルプ" />
          <bt:Override Locale="es-es" Value="Ayuda" />
          <bt:Override Locale="fr-fr" Value="Aide" />
          <bt:Override Locale="ru-ru" Value="Справка" />
          <bt:Override Locale="ko-kr" Value="도움말" />
          <bt:Override Locale="vi-vn" Value="Trợ giúp" />
          <bt:Override Locale="de-de" Value="Hilfe" />
          <bt:Override Locale="ar-sa" Value="مساعدة" />
        </bt:String>

      </bt:ShortStrings>
      <bt:LongStrings>
        <bt:String id="GetStarted.Description"
          DefaultValue="Your Sally Suite add-in loaded succesfully. Go to the Sally tab and click the 'Sally' button to get started.">
          <bt:Override Locale="zh-cn"
            Value="您的 Sally Office 套件加载项已成功加载。转到 Sally 选项卡并点击'Sally'按钮开始使用。" />
        </bt:String>
        <bt:String id="LaunchButton.Tooltip" DefaultValue="Click to Launch Sally">
          <bt:Override Locale="zh-cn" Value="点击启动 Sally 助手" />
        </bt:String>
        <bt:String id="Word.Paper.Tooltip" DefaultValue="Click to Show PaperWise">
          <bt:Override Locale="zh-cn" Value="点击显示论文助手" />
        </bt:String>
        <bt:String id="Word.Refer.Tooltip" DefaultValue="Click to Show References">
          <bt:Override Locale="zh-cn" Value="点击显示参考文献" />
        </bt:String>

        <bt:String id="Word.EquationNumbering.Tooltip"
          DefaultValue="Click to Show Equation Numbering">
          <bt:Override Locale="zh-cn" Value="为公式添加编号" />
        </bt:String>
        <bt:String id="Word.Info.Tooltip" DefaultValue="Click to Show Infographic">
          <bt:Override Locale="zh-cn" Value="点击显示信息图助手" />
        </bt:String>
        <bt:String id="Word.Plot.Tooltip" DefaultValue="Click to Show Research Plots">
          <bt:Override Locale="zh-cn" Value="点击显示科研图表助手" />
        </bt:String>
        <bt:String id="Word.Data.Tooltip" DefaultValue="Click to Show Data Analysis">
          <bt:Override Locale="zh-cn" Value="点击显示数据分析助手" />
        </bt:String>
        <bt:String id="Writing.Makelonger.Tooltip" DefaultValue="Make  selected text longer">
          <bt:Override Locale="zh-cn" Value="使所选文本更长" />
        </bt:String>
        <bt:String id="Writing.MakeShorter.Tooltip" DefaultValue="Make selected text shorter">
          <bt:Override Locale="zh-cn" Value="缩短所选文本" />
        </bt:String>
        <bt:String id="Writing.Summarize.Tooltip" DefaultValue="Summarize selected text">
          <bt:Override Locale="zh-cn" Value="总结所选文本" />
        </bt:String>
        <bt:String id="Writing.ContinueWriting.Tooltip"
          DefaultValue="Continue writing selected text">
          <bt:Override Locale="zh-cn" Value="续写所选文本" />
        </bt:String>
        <bt:String id="Writing.MakeTitles.Tooltip" DefaultValue="Make Titles">
          <bt:Override Locale="zh-cn" Value="生成标题" />
        </bt:String>
        <bt:String id="Writing.Paraphrase.Tooltip" DefaultValue="Paraphrase selected text">
          <bt:Override Locale="zh-cn" Value="改写所选文本" />
        </bt:String>
        <bt:String id="Writing.Spell.Tooltip" DefaultValue="Check spelling of selected text">
          <bt:Override Locale="zh-cn" Value="检查所选文本的拼写" />
        </bt:String>
        <bt:String id="Writing.Grammar.Tooltip"
          DefaultValue="Check spelling and grammar of selected text">
          <bt:Override Locale="zh-cn" Value="检查所选文本的拼写和语法" />
        </bt:String>
        <bt:String id="Writing.Citation.Tooltip" DefaultValue="Add citation to selected text">
          <bt:Override Locale="zh-cn" Value="为所选文本添加引用" />
        </bt:String>
        <bt:String id="Writing.RemoveComments.Tooltip"
          DefaultValue="Remove all comments in document">
          <bt:Override Locale="zh-cn" Value="删除文档中的所有注释" />
        </bt:String>
        <bt:String id="Writing.ToList.Tooltip" DefaultValue="Convert selected text to list">
          <bt:Override Locale="zh-cn" Value="将所选文本转换为列表" />
        </bt:String>
        <bt:String id="Writing.ToTable.Tooltip" DefaultValue="Convert selected text to table">
          <bt:Override Locale="zh-cn" Value="将所选文本转换为表格" />
        </bt:String>
        <bt:String id="Writing.ToFlowchart.Tooltip"
          DefaultValue="Convert selected text to flowchart">
          <bt:Override Locale="zh-cn" Value="将所选文本转换为流程图" />
        </bt:String>
        <bt:String id="Writing.ToEquation.Tooltip" DefaultValue="Convert  selected text to Equation">
          <bt:Override Locale="zh-cn" Value="将所选文本转换为公式" />
        </bt:String>
        <bt:String id="DataAnalysis.Tooltip" DefaultValue="Help you analyze sheet data">
          <bt:Override Locale="zh-cn" Value="帮助您分析表格数据" />
        </bt:String>
        <bt:String id="Vba.Tooltip" DefaultValue="Generate VBA code for you">
          <bt:Override Locale="zh-cn" Value="为您生成 VBA 代码" />
        </bt:String>
        <bt:String id="SheetTranslate.Tooltip" DefaultValue="Translate sheet data by Row">
          <bt:Override Locale="zh-cn" Value="按行翻译表格数据" />
        </bt:String>
        <bt:String id="SheetGenerate.Tooltip" DefaultValue="Generate content by Row">
          <bt:Override Locale="zh-cn" Value="按行生成内容" />
        </bt:String>
        <bt:String id="Image.Tooltip" DefaultValue="Extact information from image">
          <bt:Override Locale="zh-cn" Value="从图像中提取信息" />
        </bt:String>
        <bt:String id="Format.Tooltip" DefaultValue="Format your document smartly">
          <bt:Override Locale="zh-cn" Value="智能排版文档" />
        </bt:String>
        <bt:String id="SheetFormula.Tooltip" DefaultValue="Generate Formula for you">
          <bt:Override Locale="zh-cn" Value="为您生成公式" />
        </bt:String>
        <bt:String id="Word.Latex.Tooltip" DefaultValue="Convert LaTeX to Word">
          <bt:Override Locale="zh-cn" Value="将 LaTeX 转换为 Word 格式" />
        </bt:String>
        <bt:String id="Word.MarkToWord.Tooltip" DefaultValue="Convert Markdown to Word">
          <bt:Override Locale="zh-cn" Value="将 Markdown 转换为 Word 格式" />
        </bt:String>
        <bt:String id="Help.Tooltip" DefaultValue="Help">
          <bt:Override Locale="zh-cn" Value="帮助" />
        </bt:String>
      </bt:LongStrings>
    </Resources>
  </VersionOverrides>
</OfficeApp>`,
  outlook: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"
  xmlns:mailappor="http://schemas.microsoft.com/office/mailappversionoverrides/1.0" xsi:type="MailApp">

  <Id>02cd223c-d170-4321-b759-f198daa6ac83</Id>
  <Version>1.1.0.0</Version>
  <ProviderName>Shenzhen Shitu Management Consulting Co., Ltd</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="Sally for Outlook"/>
  <Description DefaultValue="Sally for Outlook is an artificial intelligence assistant."/>
  <IconUrl DefaultValue="{hostname}/outlook-chat/assets/logo-64.png"/>
  <HighResolutionIconUrl DefaultValue="{hostname}/outlook-chat/assets/logo-128.png"/>
  <SupportUrl DefaultValue="https://www.sally.bot/#contact"/>
  <AppDomains>
    <AppDomain>https://www.sally.bot</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Mailbox"/>
  </Hosts>
  <Requirements>
    <Sets>
      <Set Name="Mailbox" MinVersion="1.1"/>
    </Sets>
  </Requirements>
  <FormSettings>
    <Form xsi:type="ItemRead">
      <DesktopSettings>
        <SourceLocation DefaultValue="{hostname}/outlook-chat/email-chat/index.html"/>
        <RequestedHeight>250</RequestedHeight>
      </DesktopSettings>
    </Form>
    <Form xsi:type="ItemEdit">
      <DesktopSettings>
        <SourceLocation DefaultValue="{hostname}/outlook-chat/email-chat/index.html"/>
      </DesktopSettings>
    </Form>
  </FormSettings>
  <Permissions>ReadWriteItem</Permissions>
  <Rule xsi:type="RuleCollection" Mode="Or">
    <Rule xsi:type="ItemIs" ItemType="Message" FormType="Read"/>
    <Rule xsi:type="ItemIs" ItemType="Message" FormType="Edit" />

  </Rule>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides" xsi:type="VersionOverridesV1_0">
    <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides/1.1" xsi:type="VersionOverridesV1_1">
      <Requirements>
        <bt:Sets DefaultMinVersion="1.3">
          <bt:Set Name="Mailbox"/>
        </bt:Sets>
      </Requirements>
      <Hosts>
        <Host xsi:type="MailHost">
          <DesktopFormFactor>
            <ExtensionPoint xsi:type="MessageComposeCommandSurface">
              <OfficeTab id="TabDefault">
                <Group id="msgComposeGroup">
                  <Label resid="MailGroup"/>
                  <Control xsi:type="Button" id="msgComposeOpenPaneButton">
                    <Label resid="MailChatButton.Label"/>
                    <Supertip>
                      <Title resid="MailChatButton.Label"/>
                      <Description resid="MailChatButton.Tooltip"/>
                    </Supertip>
                    <Icon>
                      <bt:Image size="16" resid="Icon.16x16"/>
                      <bt:Image size="32" resid="Icon.32x32"/>
                      <bt:Image size="80" resid="Icon.80x80"/>
                    </Icon>
                    <Action xsi:type="ShowTaskpane">
                      <SourceLocation resid="MailChat.Url"/>
                    </Action>
                  </Control>
                </Group>
              </OfficeTab>
            </ExtensionPoint>
            <ExtensionPoint xsi:type="MessageReadCommandSurface">
              <OfficeTab id="TabDefault">
                <Group id="msgReadGroup">
                  <Label resid="MailGroup"/>
                  <Control xsi:type="Button" id="msgReadOpenPaneButton">
                    <Label resid="MailChatButton.Label"/>
                    <Supertip>
                      <Title resid="MailChatButton.Label"/>
                      <Description resid="MailChatButton.Tooltip"/>
                    </Supertip>
                    <Icon>
                      <bt:Image size="16" resid="Icon.16x16"/>
                      <bt:Image size="32" resid="Icon.32x32"/>
                      <bt:Image size="80" resid="Icon.80x80"/>
                    </Icon>
                    <Action xsi:type="ShowTaskpane">
                      <SourceLocation resid="MailRead.Url"/>
                    </Action>
                  </Control>
                </Group>
              </OfficeTab>
            </ExtensionPoint>
          </DesktopFormFactor>
        </Host>
      </Hosts>
      <Resources>
        <bt:Images>
          <bt:Image id="Icon.16x16" DefaultValue="{hostname}/outlook-chat/assets/logo-16.png"/>
          <bt:Image id="Icon.32x32" DefaultValue="{hostname}/outlook-chat/assets/logo-32.png"/>
          <bt:Image id="Icon.80x80" DefaultValue="{hostname}/outlook-chat/assets/logo-80.png"/>
        </bt:Images>
        <bt:Urls>
          <bt:Url id="GetStarted.LearnMoreUrl" DefaultValue="https://www.sally.bot"/>
          <bt:Url id="MailChat.Url" DefaultValue="{hostname}/outlook-chat/email-chat/index.html"/>
          <bt:Url id="MailRead.Url" DefaultValue="{hostname}/outlook-chat/email-read/index.html"/>
        </bt:Urls>
        <bt:ShortStrings>
          <bt:String id="GetStarted.Title" DefaultValue="Get started with your Sally for Outlook!"/>
          <bt:String id="MailGroup" DefaultValue="Sally Suite"/>
          <bt:String id="MailChatButton.Label" DefaultValue="Sally"/>
          <bt:String id="Help.Label" DefaultValue="Help"/>
        </bt:ShortStrings>
        <bt:LongStrings>
          <bt:String id="Mail.GetStarted.Description" DefaultValue="Your Sally for Outlook add-in loaded succesfully. Go to the HOME tab and click the 'Sally' button to get started."/>
          <bt:String id="MailChatButton.Tooltip" DefaultValue="Click to Show Sally for Outlook"/>
          <bt:String id="Help.Tooltip" DefaultValue="Help"/>
        </bt:LongStrings>
      </Resources>
    </VersionOverrides>
  </VersionOverrides>
</OfficeApp>`,
  formula: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"
  xmlns:ov="http://schemas.microsoft.com/office/taskpaneappversionoverrides" xsi:type="TaskPaneApp">
  <Id>0353bf84-caec-4960-b55e-f53b1918da44</Id>
  <Version>1.0.0.0</Version>
  <ProviderName>Shenzhen Shitu Management Consulting Co., Ltd</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="Sally AI Formula"/>
  <Description DefaultValue="Sally AI Formula is AI Formula for Excel"/>
  <IconUrl DefaultValue="{hostname}/excel-formula/assets/logo-32.png"/>
  <HighResolutionIconUrl DefaultValue="{hostname}/excel-formula/assets/logo-64.png"/>
  <SupportUrl DefaultValue="https://www.sally.bot/#contact"/>
  <AppDomains>
    <AppDomain>https://www.sally.bot</AppDomain>
  </AppDomains>
  <Hosts>
    <Host Name="Workbook"/>
  </Hosts>
  <Requirements>
    <Sets DefaultMinVersion="1.1">
      <Set Name="CustomFunctionsRuntime" MinVersion="1.1"/>
    </Sets>
  </Requirements>
  <DefaultSettings>
    <SourceLocation DefaultValue="{hostname}/excel-formula/taskpane.html"/>
  </DefaultSettings>
  <Permissions>ReadWriteDocument</Permissions>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/taskpaneappversionoverrides" xsi:type="VersionOverridesV1_0">
    <Hosts>
      <Host xsi:type="Workbook">
        <AllFormFactors>
          <ExtensionPoint xsi:type="CustomFunctions">
            <Script>
              <SourceLocation resid="Functions.Script.Url"/>
            </Script>
            <Page>
              <SourceLocation resid="Functions.Page.Url"/>
            </Page>
            <Metadata>
              <SourceLocation resid="Functions.Metadata.Url"/>
            </Metadata>
            <Namespace resid="Functions.Namespace"/>
          </ExtensionPoint>
        </AllFormFactors>
        <DesktopFormFactor>
          <GetStarted>
            <Title resid="GetStarted.Title"/>
            <Description resid="GetStarted.Description"/>
            <LearnMoreUrl resid="GetStarted.LearnMoreUrl"/>
          </GetStarted>
          <FunctionFile resid="Commands.Url"/>
          <ExtensionPoint xsi:type="PrimaryCommandSurface">
            <OfficeTab id="TabHome">
              <Group id="CommandsGroup">
                <Label resid="CommandsGroup.Label"/>
                <Icon>
                  <bt:Image size="16" resid="Icon.16x16"/>
                  <bt:Image size="32" resid="Icon.32x32"/>
                  <bt:Image size="80" resid="Icon.80x80"/>
                </Icon>
                <Control xsi:type="Button" id="TaskpaneButton">
                  <Label resid="TaskpaneButton.Label"/>
                  <Supertip>
                    <Title resid="TaskpaneButton.Label"/>
                    <Description resid="TaskpaneButton.Tooltip"/>
                  </Supertip>
                  <Icon>
                    <bt:Image size="16" resid="Icon.16x16"/>
                    <bt:Image size="32" resid="Icon.32x32"/>
                    <bt:Image size="80" resid="Icon.80x80"/>
                  </Icon>
                  <Action xsi:type="ShowTaskpane">
                    <TaskpaneId>ButtonId1</TaskpaneId>
                    <SourceLocation resid="Taskpane.Url"/>
                  </Action>
                </Control>
              </Group>
            </OfficeTab>
          </ExtensionPoint>
        </DesktopFormFactor>
      </Host>
    </Hosts>
    <Resources>
      <bt:Images>
        <bt:Image id="Icon.16x16" DefaultValue="{hostname}/excel-formula/assets/logo-16.png"/>
        <bt:Image id="Icon.32x32" DefaultValue="{hostname}/excel-formula/assets/logo-32.png"/>
        <bt:Image id="Icon.80x80" DefaultValue="{hostname}/excel-formula/assets/logo-80.png"/>
      </bt:Images>
      <bt:Urls>
        <bt:Url id="Functions.Script.Url" DefaultValue="{hostname}/excel-formula/functions.js"/>
        <bt:Url id="Functions.Metadata.Url" DefaultValue="{hostname}/excel-formula/functions.json"/>
        <bt:Url id="Functions.Page.Url" DefaultValue="{hostname}/excel-formula/functions.html"/>
        <bt:Url id="GetStarted.LearnMoreUrl" DefaultValue="https://www.sally.bot"/>
        <bt:Url id="Commands.Url" DefaultValue="{hostname}/excel-formula/commands.html"/>
        <bt:Url id="Taskpane.Url" DefaultValue="{hostname}/excel-formula/taskpane.html"/>
      </bt:Urls>
      <bt:ShortStrings>
        <bt:String id="Functions.Namespace" DefaultValue="SL"/>
        <bt:String id="GetStarted.Title" DefaultValue="Welcome to Sally AI Formula">
          <bt:Override Locale="zh-CN" Value="欢迎使用 Sally AI 公式助手"/>
          <bt:Override Locale="ja-JP" Value="Sally AI 数式へようこそ"/>
          <bt:Override Locale="fr-FR" Value="Bienvenue dans Sally AI Formula"/>
          <bt:Override Locale="es-ES" Value="Bienvenido a Sally AI Formula"/>
          <bt:Override Locale="de-DE" Value="Willkommen bei Sally AI Formula"/>
          <bt:Override Locale="ar-SA" Value="مرحبًا بك في Sally AI Formula"/>
          <bt:Override Locale="ko-KR" Value="Sally AI 수식에 오신 것을 환영합니다"/>
          <bt:Override Locale="vi-VN" Value="Chào mừng đến với Sally AI Formula"/>
        </bt:String>
        <bt:String id="CommandsGroup.Label" DefaultValue="Commands Group">
          <bt:Override Locale="zh-CN" Value="命令组"/>
          <bt:Override Locale="ja-JP" Value="コマンドグループ"/>
          <bt:Override Locale="fr-FR" Value="Groupe de commandes"/>
          <bt:Override Locale="es-ES" Value="Grupo de comandos"/>
          <bt:Override Locale="de-DE" Value="Befehlsgruppe"/>
          <bt:Override Locale="ar-SA" Value="مجموعة الأوامر"/>
          <bt:Override Locale="ko-KR" Value="명령 그룹"/>
          <bt:Override Locale="vi-VN" Value="Nhóm lệnh"/>
        </bt:String>
        <bt:String id="TaskpaneButton.Label" DefaultValue="AI Formula">
          <bt:Override Locale="zh-CN" Value="AI 公式助手"/>
          <bt:Override Locale="ja-JP" Value="AI 数式"/>
          <bt:Override Locale="fr-FR" Value="Formule IA"/>
          <bt:Override Locale="es-ES" Value="Fórmula IA"/>
          <bt:Override Locale="de-DE" Value="KI-Formel"/>
          <bt:Override Locale="ar-SA" Value="صيغة الذكاء الاصطناعي"/>
          <bt:Override Locale="ko-KR" Value="AI 수식"/>
          <bt:Override Locale="vi-VN" Value="Công thức AI"/>
        </bt:String>
      </bt:ShortStrings>

      <bt:LongStrings>
        <bt:String id="GetStarted.Description" DefaultValue="Sally AI Formula help you to use AI in Excel">
          <bt:Override Locale="zh-CN" Value="Sally AI 公式助手帮助你在 Excel 中使用 AI"/>
          <bt:Override Locale="ja-JP" Value="Sally AI 数式は Excel で AI を使うのをサポートします"/>
          <bt:Override Locale="fr-FR" Value="Sally AI Formula vous aide à utiliser l'IA dans Excel"/>
          <bt:Override Locale="es-ES" Value="Sally AI Formula te ayuda a usar IA en Excel"/>
          <bt:Override Locale="de-DE" Value="Sally AI Formula hilft Ihnen, KI in Excel zu verwenden"/>
          <bt:Override Locale="ar-SA" Value="Sally AI Formula تساعدك على استخدام الذكاء الاصطناعي في Excel"/>
          <bt:Override Locale="ko-KR" Value="Sally AI 수식은 Excel에서 AI 사용을 도와줍니다"/>
          <bt:Override Locale="vi-VN" Value="Sally AI Formula giúp bạn sử dụng AI trong Excel"/>
        </bt:String>
        <bt:String id="TaskpaneButton.Tooltip" DefaultValue="Click to Show Sally AI Formula">
          <bt:Override Locale="zh-CN" Value="点击显示 Sally AI 公式助手"/>
          <bt:Override Locale="ja-JP" Value="クリックして Sally AI 数式を表示"/>
          <bt:Override Locale="fr-FR" Value="Cliquez pour afficher Sally AI Formula"/>
          <bt:Override Locale="es-ES" Value="Haz clic para mostrar Sally AI Formula"/>
          <bt:Override Locale="de-DE" Value="Klicken Sie, um Sally AI Formula anzuzeigen"/>
          <bt:Override Locale="ar-SA" Value="انقر لعرض Sally AI Formula"/>
          <bt:Override Locale="ko-KR" Value="클릭하여 Sally AI 수식을 표시하세요"/>
          <bt:Override Locale="vi-VN" Value="Nhấn để hiển thị Sally AI Formula"/>
        </bt:String>
      </bt:LongStrings>
    </Resources>
  </VersionOverrides>
</OfficeApp>`
}

export default function Manifest() {
  const [type, setType] = useState<'office' | 'outlook' | 'formula'>('office')
  const [hostname, setHostname] = useState('')
  const [preview, setPreview] = useState('')

  useEffect(() => {
    const content = manifest[type].replace(/{hostname}/g, hostname || '{hostname}')
    setPreview(content)
  }, [type, hostname])

  const handleDownload = () => {
    const content = manifest[type].replace(/{hostname}/g, hostname)
    const blob = new Blob([content], { type: 'text/plain' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `manifest.xml`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
  }
  useEffect(() => {
    const hostname = window.location.hostname;
    const port = 5894;
    // const protocol = window.location.protocol;
    const url = `https://${hostname}${port ? `:${port}` : ''}`;
    setHostname(url)
  }, [])

  return (
    <div className="container mx-auto py-2">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Install Office Add-in</h1>
      </div>

      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-bold">Install Certificate
        </h2>
      </div>
      <div className="space-y-4">
        <p>
          1. Download the root CA certificate file to your local machine
        </p>
        <a
          className="flex items-center gap-2 text-blue-600 hover:underline"
          href='/rootCA.crt'
          target='_blank'
        >
          Download rootCA.crt
        </a>
      </div>
      <div className="space-y-6 mt-6">
        <p>
          2. Follow the instructions for your operating system
        </p>
        {/* Windows Instructions */}
        <div className="border rounded-lg p-4">
          <h3 className="font-semibold text-lg mb-3">Windows</h3>
          <ol className="list-decimal list-inside space-y-2 text-sm">
            <li>Double-click the downloaded <code className="bg-gray-100 px-1 rounded">rootCA.crt</code> file</li>
            <li>Click <strong>&quot;Install Certificate...&quot;</strong> button</li>
            <li>Select <strong>&quot;Local Machine&quot;</strong> and click <strong>&quot;Next&quot;</strong></li>
            <li>Choose <strong>&quot;Place all certificates in the following store&quot;</strong></li>
            <li>Click <strong>&quot;Browse&quot;</strong> and select <strong>&quot;Trusted Root Certification Authorities&quot;</strong></li>
            <li>Click <strong>&quot;Next&quot;</strong> and then <strong>&quot;Finish&quot;</strong></li>
            <li>Click <strong>&quot;Yes&quot;</strong> on the security warning dialog</li>
          </ol>
        </div>

        {/* macOS Instructions */}
        <div className="border rounded-lg p-4">
          <h3 className="font-semibold text-lg mb-3 text-gray-600">macOS</h3>
          <ol className="list-decimal list-inside space-y-2 text-sm">
            <li>Double-click the downloaded <code className="bg-gray-100 px-1 rounded">rootCA.crt</code> file</li>
            <li>Keychain Access will open automatically</li>
            <li>Enter your admin password when prompted</li>
            <li>Find the certificate in the <strong>&quot;System&quot;</strong> keychain</li>
            <li>Double-click the certificate to open its details</li>
            <li>Expand the <strong>&quot;Trust&quot;</strong> section</li>
            <li>Set <strong>&quot;When using this certificate&quot;</strong> to <strong>&quot;Always Trust&quot;</strong></li>
            <li>Close the dialog and enter your password to save changes</li>
          </ol>
        </div>
      </div>
      <div className="flex justify-between items-center mb-4 mt-6">
        <h2 className="text-xl font-bold">Deploy Manifest</h2>
      </div>
      <div className='flex flex-col space-y-4'>
        <div className="space-y-2">
          <Label>Select Client</Label>
          <RadioGroup
            defaultValue="office"
            onValueChange={(value) => setType(value as 'office' | 'outlook')}
            className="flex space-x-4"
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="office" id="office" />
              <Label htmlFor="office">Office</Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="outlook" id="outlook" />
              <Label htmlFor="outlook">Outlook</Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="formula" id="formula" />
              <Label htmlFor="outlook">AI Formula</Label>
            </div>
          </RadioGroup>
        </div>

        <div className="space-y-2">
          <Label htmlFor="hostname">Domain name of IP address</Label>
          <Input
            id="hostname"
            placeholder="Plesese enter your domain name or IP address"
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label>Preview</Label>
          <Textarea
            value={preview}
            readOnly
            className="min-h-[200px] font-mono"
          />
        </div>
      </div>

      <div className="py-2">
        <Button
          onClick={handleDownload}
          disabled={!hostname}
        >
          Download
        </Button>
      </div>
    </div>
  )
}
