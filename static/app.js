const $ = id => document.getElementById(id);
let selectedFile = null, latestResult = null, debounceTimer = null;

async function loadExamples() {
  try {
    const response = await fetch('/api/examples');
    const examples = await response.json();
    examples.forEach(item => {
      const option = document.createElement('option');
      option.value = item.file; option.textContent = item.name;
      $('exampleSelect').appendChild(option);
    });
  } catch (e) { showError('Could not load example datasets.'); }
}
loadExamples();

$('contamination').addEventListener('input', e => {
  $('contaminationValue').textContent = `${Math.round(Number(e.target.value)*100)}%`;
  scheduleRerun();
});
$('estimators').addEventListener('input', e => {
  $('estimatorsValue').textContent = e.target.value;
  scheduleRerun();
});
$('exampleSelect').addEventListener('change', () => {
  if ($('exampleSelect').value) {
    selectedFile = null; $('csvFile').value = ''; $('fileName').textContent = 'Using example: ' + $('exampleSelect').selectedOptions[0].text;
    $('runBtn').disabled = false; runDetection();
  }
});
$('csvFile').addEventListener('change', e => {
  selectedFile = e.target.files[0] || null;
  if (selectedFile) {
    $('exampleSelect').value = ''; $('fileName').textContent = selectedFile.name;
    $('runBtn').disabled = false; runDetection();
  }
});
$('uploadZone').addEventListener('dragover', e => { e.preventDefault(); $('uploadZone').classList.add('drag'); });
$('uploadZone').addEventListener('dragleave', () => $('uploadZone').classList.remove('drag'));
$('uploadZone').addEventListener('drop', e => {
  e.preventDefault(); $('uploadZone').classList.remove('drag');
  const file = e.dataTransfer.files[0];
  if (file && file.name.toLowerCase().endsWith('.csv')) {
    selectedFile = file; $('csvFile').value = ''; $('exampleSelect').value = '';
    $('fileName').textContent = file.name; $('runBtn').disabled = false; runDetection();
  } else showError('Please drop a CSV file.');
});
$('runBtn').addEventListener('click', runDetection);
$('xFeature').addEventListener('change', () => { if (latestResult) runDetection(); });
$('yFeature').addEventListener('change', () => { if (latestResult) runDetection(); });

function scheduleRerun() {
  if (!latestResult) return;
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(runDetection, 350);
}
function showError(message) {
  $('errorBox').textContent = message; $('errorBox').classList.remove('hidden');
}
function clearError() { $('errorBox').classList.add('hidden'); }

async function runDetection() {
  if (!selectedFile && !$('exampleSelect').value) return;
  clearError(); $('runBtn').disabled = true; $('runStatus').textContent = 'ANALYZING…'; $('runStatus').classList.remove('done');
  const form = new FormData();
  if (selectedFile) form.append('file', selectedFile);
  else form.append('example', $('exampleSelect').value);
  form.append('contamination', $('contamination').value);
  form.append('n_estimators', $('estimators').value);
  if ($('xFeature').value) form.append('x_feature', $('xFeature').value);
  if ($('yFeature').value) form.append('y_feature', $('yFeature').value);
  try {
    const response = await fetch('/api/detect', {method:'POST', body:form});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Analysis failed.');
    latestResult = data; populateFeatureSelectors(data.features, data.x_feature, data.y_feature);
    renderDashboard(data); $('emptyState').classList.add('hidden'); $('dashboard').classList.remove('hidden');
    $('runStatus').textContent = 'ANALYSIS COMPLETE'; $('runStatus').classList.add('done');
  } catch (error) { showError(error.message); $('runStatus').textContent = 'CHECK INPUT'; }
  finally { $('runBtn').disabled = !(selectedFile || $('exampleSelect').value); }
}
function populateFeatureSelectors(features, x, y) {
  [['xFeature',x],['yFeature',y]].forEach(([id, selected]) => {
    const select = $(id), previous = select.value;
    select.innerHTML = '';
    features.forEach(feature => {
      const option = document.createElement('option'); option.value = feature; option.textContent = feature;
      select.appendChild(option);
    });
    select.value = features.includes(previous) ? previous : selected;
    select.disabled = false;
  });
}
function renderDashboard(data) {
  $('totalMetric').textContent = data.rows_analyzed.toLocaleString();
  $('anomalyMetric').textContent = data.anomaly_count.toLocaleString();
  $('normalMetric').textContent = data.normal_count.toLocaleString();
  $('rateMetric').textContent = `${data.anomaly_percent}%`;
  $('anomalySub').textContent = `${data.anomaly_percent}% of records flagged`;
  $('meanScore').textContent = `${data.score_mean}/100`;
  $('droppedRows').textContent = data.rows_dropped.toLocaleString();
  $('insightText').textContent = `${data.anomaly_count} of ${data.rows_analyzed} analyzed records were flagged as unusual. With contamination set to ${$('contaminationValue').textContent}, the model is configured to identify approximately this share of observations as outliers. Review the highlighted points and their scores before taking action.`;
  $('chartSubtitle').textContent = `${data.x_feature} vs ${data.y_feature} · ${data.dataset}`;
  $('tableCount').textContent = `${data.preview.length} ROWS`;
  const normal = data.points.filter(p=>p.label==='Normal'), anomalies = data.points.filter(p=>p.label==='Anomaly');
  const common = {type:'scatter',mode:'markers',hovertemplate:'Row %{customdata[0]}<br>'+data.x_feature+': %{x}<br>'+data.y_feature+': %{y}<br>Anomaly score: %{customdata[1]}<extra></extra>'};
  const traces = [
    {...common,name:'Normal',x:normal.map(p=>p.x),y:normal.map(p=>p.y),customdata:normal.map(p=>[p.row,p.score]),marker:{color:'#6d9cff',size:7,opacity:.72}},
    {...common,name:'Anomaly',x:anomalies.map(p=>p.x),y:anomalies.map(p=>p.y),customdata:anomalies.map(p=>[p.row,p.score]),marker:{color:'#ff6d82',size:10,opacity:.95,line:{color:'#ffd0d7',width:1}}}
  ];
  const layout = {paper_bgcolor:'rgba(0,0,0,0)',plot_bgcolor:'rgba(0,0,0,0)',font:{family:'DM Sans',color:'#9aa9c0',size:10},margin:{l:55,r:15,t:12,b:48},xaxis:{title:data.x_feature,gridcolor:'#26344b',zerolinecolor:'#35445d'},yaxis:{title:data.y_feature,gridcolor:'#26344b',zerolinecolor:'#35445d'},legend:{orientation:'h',x:0,y:1.13},hoverlabel:{bgcolor:'#17243a',bordercolor:'#41516d',font:{color:'#fff'}}};
  Plotly.react('scatterPlot',traces,layout,{responsive:true,displaylogo:false});
  const scores = data.points.map(p=>p.score);
  Plotly.react('scorePlot',[{x:scores,type:'histogram',nbinsx:18,marker:{color:'#58cdbf',line:{color:'#15283a',width:1}},hovertemplate:'Score range: %{x}<br>Records: %{y}<extra></extra>'}],{
    paper_bgcolor:'rgba(0,0,0,0)',plot_bgcolor:'rgba(0,0,0,0)',font:{family:'DM Sans',color:'#91a0b9',size:9},margin:{l:35,r:10,t:8,b:35},
    xaxis:{title:'Anomaly score (0–100)',gridcolor:'#26344b'},yaxis:{title:'Records',gridcolor:'#26344b'}
  },{responsive:true,displaylogo:false});
  const cols = [...data.features,'anomaly_label','anomaly_score'];
  $('tableHead').innerHTML = '<tr>'+cols.map(c=>`<th>${escapeHtml(c.replaceAll('_',' ').toUpperCase())}</th>`).join('')+'</tr>';
  $('tableBody').innerHTML = data.preview.map(row=>'<tr>'+cols.map(c=>{
    let value = row[c]; if (typeof value === 'number') value = Number(value.toFixed(3));
    const cls = c==='anomaly_label' ? (value==='Anomaly'?'label-anomaly':'label-normal') : '';
    return `<td class="${cls}">${escapeHtml(String(value ?? ''))}</td>`;
  }).join('')+'</tr>').join('');
}
function escapeHtml(value) {
  return value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
