const fs = require('fs');
const path = require('path');

// Ayarlar
const COMPONENTS_DIR = path.resolve('components');
const OUTPUT_DIR = path.resolve('registry');

// Registry Klasörü yoksa oluştur
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR);
}

// Componentleri Oku ve JSON'a Çevir
const files = fs.readdirSync(COMPONENTS_DIR);

files.forEach((file: string) => {
  if (!file.endsWith('.tsx')) return;

  const componentName = file.replace('.tsx', '');
  const filePath = path.join(COMPONENTS_DIR, file);
  const content = fs.readFileSync(filePath, 'utf-8');

  // Shadcn Registry JSON Formatı
  const registryItem = {
    name: componentName,
    type: "registry:ui",
    dependencies: [
       "framer-motion", 
       "clsx", 
       "tailwind-merge"
    ], // Componentin ihtiyaç duyduğu paketleri buraya ekleyebilirsin
    files: [
      {
        path: `ui/${file}`, // İndiren kişinin projesinde nereye konacağı
        content: content,
        type: "registry:ui"
      }
    ]
  };

  // JSON Dosyasını Yaz
  const outputPath = path.join(OUTPUT_DIR, `${componentName}.json`);
  fs.writeFileSync(outputPath, JSON.stringify(registryItem, null, 2));

  console.log(`✅ ${componentName} için registry oluşturuldu.`);
});