import React, { useState, useEffect } from 'react';
import { useProfile } from '../../hooks/useProfile';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { PageHeader } from '../../components/ui/PageHeader';
import { Sparkles, RefreshCw, Key, Save } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { validateGeminiConfiguration } from '../../lib/aiService';

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

const GEMINI_MODEL_OPTIONS = [
  // Serie Gemini 4
  { value: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Recomendado - Rápido y eficiente)' },
  { value: 'gemini-4-neon', label: 'Gemini 4 Neon (Equilibrio entre razonamiento y velocidad)' },
  { value: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Máximo razonamiento y precisión)' },
  // Serie Gemini 3
  { value: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Ultra rápido y versátil)' },
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Ligero y económico)' },
  // Serie Gemini 2.5 (Compatibilidad)
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Estándar anterior)' },
  { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Precisión anterior)' },
] as const;

const AVAILABLE_MODEL_IDS = new Set<string>(GEMINI_MODEL_OPTIONS.map((m) => m.value));

export const GeminiConfigPage = () => {
  const { profile, loading, updateProfile } = useProfile();
  
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(DEFAULT_GEMINI_MODEL);
  const [testingConnection, setTestingConnection] = useState(false);

  useEffect(() => {
    if (profile) {
      setGeminiApiKey(profile.gemini_api_key || '');
      const savedModel = profile.gemini_model || '';
      setGeminiModel(AVAILABLE_MODEL_IDS.has(savedModel) ? savedModel : DEFAULT_GEMINI_MODEL);
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestingConnection(true);
    const success = await updateProfile(
      profile?.full_name || '',
      undefined,
      geminiApiKey,
      geminiModel
    );
    if (success) {
      if (geminiApiKey && geminiApiKey.trim() !== '') {
        toast.loading('Validando conexión con Gemini...', { id: 'gemini-test' });
        const testResult = await validateGeminiConfiguration();
        if (testResult.success) {
          toast.success('Configuración guardada y conexión con Gemini validada con éxito ✨', { id: 'gemini-test' });
        } else {
          toast.error(`Configuración guardada, pero falló la prueba de Gemini: ${testResult.error || 'Verifica la clave API'}`, { id: 'gemini-test', duration: 7000 });
        }
      } else {
        toast.success('Configuración de IA actualizada correctamente');
      }
    } else {
      toast.error('Error al actualizar la configuración de IA');
    }
    setTestingConnection(false);
  };

  const handleTestConnection = async () => {
    if (!geminiApiKey || geminiApiKey.trim() === '') {
      toast.error('Ingresa una Clave API de Gemini para poder realizar la prueba.');
      return;
    }

    setTestingConnection(true);
    toast.loading('Guardando configuración y probando conexión...', { id: 'gemini-manual-test' });
    const saveSuccess = await updateProfile(
      profile?.full_name || '',
      undefined,
      geminiApiKey,
      geminiModel
    );
    
    if (!saveSuccess) {
      toast.error('Error al guardar la configuración antes de la prueba.', { id: 'gemini-manual-test' });
      setTestingConnection(false);
      return;
    }

    const testResult = await validateGeminiConfiguration();
    if (testResult.success) {
      toast.success('¡Conexión exitosa! El modelo responde correctamente ✨', { id: 'gemini-manual-test', duration: 4000 });
    } else {
      toast.error(`Fallo de conexión: ${testResult.error || 'Verifica tu API Key o modelo.'}`, { id: 'gemini-manual-test', duration: 7000 });
    }
    setTestingConnection(false);
  };

  return (
    <div className="p-4 max-w-lg mx-auto pb-20">
      <PageHeader 
        title="Asistente de IA" 
        subtitle="Configuración de Gemini"
      />

      <div className="card space-y-6">
        <div className="flex items-center gap-3 p-4 rounded-xl bg-purple-500/5 border border-purple-500/10">
          <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
            <Sparkles size={20} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-primary tracking-wide">Asistente de IA (Gemini)</h3>
            <p className="text-xs text-secondary">Autocompleta tus productos con análisis de fotos</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          <Input
            label="Clave API de Gemini"
            placeholder="AIzaSy..."
            type="password"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
          />
          
          <Select
            label="Modelo de IA (Gemini)"
            value={geminiModel}
            onChange={(e) => setGeminiModel(e.target.value)}
          >
            {GEMINI_MODEL_OPTIONS.map((model) => (
              <option key={model.value} value={model.value} className="bg-surface text-primary">
                {model.label}
              </option>
            ))}
          </Select>

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testingConnection}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-4 border border-purple-500/20 hover:border-purple-500/40 bg-purple-500/5 hover:bg-purple-500/10 text-purple-600 dark:text-purple-300 rounded-xl text-xs font-bold transition-all active:scale-[0.98] disabled:opacity-50"
          >
            {testingConnection ? (
              <>
                <RefreshCw size={14} className="animate-spin text-purple-500 dark:text-purple-400" />
                <span>Probando Conexión con Gemini...</span>
              </>
            ) : (
              <>
                <Sparkles size={14} className="text-purple-500 dark:text-purple-400" />
                <span>Probar Conexión en Caliente</span>
              </>
            )}
          </button>

          <a
            href="https://aistudio.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 transition-colors font-medium mt-1 ml-1 hover:underline"
          >
            <Key size={12} />
            Obtener clave de API gratuita en Google AI Studio →
          </a>

          <Button 
            type="submit" 
            className="w-full" 
            loading={loading}
            icon={Save}
            size="lg"
          >
            Guardar Configuración
          </Button>
        </form>
      </div>
    </div>
  );
};
