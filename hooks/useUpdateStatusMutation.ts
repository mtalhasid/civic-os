import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { toast } from 'sonner';

type StatusUpdateInput = {
  reportId: string;
  status: string;
  note?: string;
  fixPhotoUrl?: string;
  rejectionReason?: string;
  workPhotoUrls?: string[];
};

export function useUpdateStatusMutation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (input: StatusUpdateInput) => {
      const { reportId, ...body } = input;
      
      const res = await fetch(`/api/reports/${reportId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to update status');
      }
      
      return res.json();
    },
    
    onMutate: async ({ reportId, status }) => {
      await queryClient.cancelQueries({ 
        queryKey: queryKeys.reportDetail(reportId) 
      });
      
      const previousReport = queryClient.getQueryData(
        queryKeys.reportDetail(reportId)
      );
      
      queryClient.setQueryData(
        queryKeys.reportDetail(reportId),
        (old: any) => {
          if (!old) return old;
          
          return {
            ...old,
            status,
            updatedAt: new Date().toISOString(),
          };
        }
      );
      
      return { previousReport };
    },
    
    onError: (err, { reportId }, context) => {
      if (context?.previousReport) {
        queryClient.setQueryData(
          queryKeys.reportDetail(reportId),
          context.previousReport
        );
      }
      toast.error('Failed to update status. Please try again.');
    },
    
    onSuccess: (data, { reportId }) => {
      queryClient.invalidateQueries({ 
        queryKey: queryKeys.reportDetail(reportId) 
      });
      
      queryClient.invalidateQueries({ 
        queryKey: ['reports', 'list'],
        exact: false,
      });
      
      queryClient.invalidateQueries({ 
        queryKey: ['dashboard', 'feed'],
        exact: false,
      });
      
      toast.success('Status updated successfully');
    },
  });
}
