export function useProcessedData(contagemData: any, perfilCiclistas: any) {
  const processedPerfilData = perfilCiclistas?.locations ? {
    type: 'FeatureCollection',
    features: perfilCiclistas.locations.map((location: any, index: number) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [location.coordinates.lon, location.coordinates.lat]
      },
      properties: {
        id: `profile_${index}`,
        name: location.location_info.street,
        neighborhood: location.location_info.neighborhood,
        area: location.location_info.area,
        survey_year: String(location.location_info.survey_year),
        total_responses: parseInt(location.statistics.total_responses),
        avg_age: location.statistics.avg_age,
        male_percentage: location.statistics.gender_distribution.male_percentage,
        female_percentage: location.statistics.gender_distribution.female_percentage,
        accidents_percentage: location.statistics.accidents_percentage,
        top_motivation: location.statistics.top_motivation,
        type: 'perfil'
      }
    }))
  } : null;

  const processedContagemData = contagemData ? {
    type: 'FeatureCollection',
    features: [
      // Cada edição de cada local vira uma feature com o seu ano, para o filtro de anos do mapa.
      ...(contagemData.ameciclo || []).flatMap((ponto: any) => {
        const lat = parseFloat(ponto.latitude);
        const lng = parseFloat(ponto.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];

        return (ponto.counts || []).map((count: any) => {
          const totalCyclists = count.total_cyclists || 0;
          const date = count.date || ponto.created_at || '';
          const year = date ? String(date).slice(0, 4) : '';

          return {
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [lng, lat]
            },
            properties: {
              id: `ameciclo_${ponto.id}_${count.id ?? year}`,
              location_id: ponto.id,
              name: ponto.name,
              city: ponto.city,
              count: totalCyclists,
              total_cyclists: totalCyclists,
              type: 'Contagem',
              source: 'ameciclo',
              date: date ? String(date).slice(0, 10) : '',
              year,
              last_count_date: date ? new Date(date).toLocaleDateString('pt-BR', { year: 'numeric', month: '2-digit' }) : 'Sem dado',
              mulheres: count.women || count.mulheres || 0,
              carona: count.passengers || count.carona || 0,
              servico: count.service || count.servico || 0,
              cargueira: count.cargo || count.cargueira || 0,
              contramao: count.wrong_way || count.contramao || 0,
              calcada: count.sidewalk || count.calcada || 0,
              criancas: count.children || count.criancas || 0,
              capacete: count.helmet || count.capacete || 0
            }
          };
        });
      }),
      ...(contagemData.prefeitura || []).map((ponto: any, index: number) => {
        const lat = parseFloat(ponto.coordinates?.latitude || 0);
        const lng = parseFloat(ponto.coordinates?.longitude || 0);
        const totalCyclists = ponto.total_cyclists || 0;
        const date = ponto.date || ponto.created_at || '';
        const year = date ? String(date).slice(0, 4) : '';
        
        return {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [lng, lat]
          },
          properties: {
            id: `prefeitura_${index}`,
            name: ponto.name || `Ponto ${index + 1}`,
            city: 'Recife',
            count: totalCyclists,
            total_cyclists: totalCyclists,
            type: 'Contagem',
            source: 'prefeitura',
            date: date ? String(date).slice(0, 10) : '',
            year,
            last_count_date: date ? new Date(date).toLocaleDateString('pt-BR', { year: 'numeric', month: '2-digit' }) : 'Sem dado'
          }
        };
      })
    ]
  } : null;

  return {
    processedPerfilData,
    processedContagemData
  };
}
