---
name: install-wps-addin
description: Install WPS add-ins, including both online and script methods
keywords: sally, installation, WPS add-in, WPS plugin
---

# WPS Add-in

## Online Installation (Windows)

1. Open the WPS client and open a document.  
2. Open the [WPS Add-in Installation Link](http://localhost:5893/wps-doc/entry/publish.html).  
3. Click to install the wps-doc or wps-sheet plugin.  
4. After installation, open a new WPS document, wait a moment, and you will see the Sally menu on the toolbar.

## Script Installation (Windows/Mac)

Copy and paste the following command in your terminal or PowerShell:

### macOS (Terminal)

Copy and paste the following command into Terminal:

```bash
DIR="$HOME/Library/Containers/com.kingsoft.wpsoffice.mac/Data/.kingsoft/wps/jsaddons"
mkdir -p "$DIR" && python3 -c "
import os, xml.etree.ElementTree as ET

path = \"$DIR/publish.xml\"

new_plugins = [
    {'name': 'wps-doc',   'install': 'http://localhost:5893', 'url': 'http://localhost:5893/wps-doc/entry/',   'type': 'wps', 'debug': ''},
    {'name': 'wps-sheet', 'install': 'http://localhost:5893', 'url': 'http://localhost:5893/wps-sheet/entry/', 'type': 'et',  'debug': ''},
    {'name': 'wps-slide', 'install': 'http://localhost:5893', 'url': 'http://localhost:5893/wps-slide/entry/', 'type': 'wpp', 'debug': ''},
]

if os.path.exists(path):
    tree = ET.parse(path)
    root = tree.getroot()
else:
    root = ET.Element('jsplugins')
    tree = ET.ElementTree(root)

existing_names = {p.get('name') for p in root.findall('jspluginonline')}

for plugin in new_plugins:
    if plugin['name'] not in existing_names:
        elem = ET.SubElement(root, 'jspluginonline')
        for k, v in plugin.items():
            elem.set(k, v)

tree.write(path, encoding='utf-8', xml_declaration=True)
print('[SUCCESS] WPS Plugin installed successfully! Please restart WPS Office')
"
```

### Windows (CMD)

Copy and paste the following command into CMD:

```cmd
powershell -NoProfile -ExecutionPolicy Bypass -Command "$dir = \"$env:APPDATA\kingsoft\wps\jsaddons\"; New-Item -ItemType Directory -Force -Path $dir | Out-Null; $file = Join-Path $dir 'publish.xml'; $newPlugins = @( @{name='wps-doc'; install='http://localhost:5893'; url='http://localhost:5893/wps-doc/entry/'; type='wps'; debug=''}, @{name='wps-sheet'; install='http://localhost:5893'; url='http://localhost:5893/wps-sheet/entry/'; type='et'; debug=''}, @{name='wps-slide'; install='http://localhost:5893'; url='http://localhost:5893/wps-slide/entry/'; type='wpp'; debug=''} ); if (Test-Path $file) { [xml]$xml = Get-Content $file } else { $xml = New-Object XML; [void]$xml.AppendChild($xml.CreateElement('jsplugins')) }; $existingNames = @($xml.jsplugins.jspluginonline | ForEach-Object { $_.name }); foreach ($plugin in $newPlugins) { if ($plugin.name -notin $existingNames) { $elem = $xml.CreateElement('jspluginonline'); foreach ($key in $plugin.Keys) { $attr = $xml.CreateAttribute($key); $attr.Value = $plugin[$key]; [void]$elem.Attributes.Append($attr) }; [void]$xml.DocumentElement.AppendChild($elem) } }; $xml.Save($file); Write-Host '[SUCCESS] WPS Plugin installed successfully! Please restart WPS Office'"
```

After the command finishes running, restart WPS. If a permission dialog pops up, click Confirm. Wait a moment, and the Sally menu will appear on the ribbon.